// Play Swap — GIWA Sepolia DEX interface
"use client";

import { useCallback, useState } from "react";

const CHAIN_ID = 91342;
const EXPLORER = "https://sepolia-explorer.giwa.io";
const EXPLORER_TX = (hash: string) => `${EXPLORER}/tx/${hash}`;
const EXPLORER_ADDRESS = (address: string) => `${EXPLORER}/address/${address}`;

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

type Tab = "swap" | "pools" | "create" | "liquidity";
type Tx = { to: string; data: string; value?: string };
type ApiResult = {
  ok: boolean; error?: string; chainId?: number; action?: string;
  transaction?: Tx; approvalTransactions?: Tx[]; predictedPool?: string;
  pool?: string; factory?: string; pair?: { base: TokenInfo; quote: TokenInfo };
  base?: TokenInfo; quote?: unknown; transactions?: Tx[]; amountIn?: string; amountOut?: string; amountInLeft?: string;
  activeId?: number; currentFeeBps?: number; binStepBps?: number;
  reserves?: { base: string; quote: string; totalShares: string };
  [key: string]: unknown;
};
type TokenInfo = { address: string; symbol: string; decimals: number };
type HistoryItem = { label: string; hash: string; status: "pending" | "confirmed" | "failed" };
type OwnedPosition = { tokenId: string; pool: string; lowerBinId: number; upperBinId: number };

export default function Home() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState("Wallet not connected");
  const [tab, setTab] = useState<Tab>("swap");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [ownedPositions, setOwnedPositions] = useState<OwnedPosition[]>([]);
  const [positionsLoaded, setPositionsLoaded] = useState(false);
  const [lastResult, setLastResult] = useState<ApiResult | null>(null);

  const [poolAddress, setPoolAddress] = useState("");
  const [poolData, setPoolData] = useState<ApiResult | null>(null);

  const [baseToken, setBaseToken] = useState("");
  const [quoteToken, setQuoteToken] = useState("");
  const [binStep, setBinStep] = useState("25");
  const [activeId, setActiveId] = useState("0");

  const [swapPool, setSwapPool] = useState("");
  const [swapDirection, setSwapDirection] = useState("quote-for-base");
  const [swapAmount, setSwapAmount] = useState("1");
  const [swapQuote, setSwapQuote] = useState<ApiResult | null>(null);

  const [lpPool, setLpPool] = useState("");
  const [lpBase, setLpBase] = useState("0");
  const [lpQuote, setLpQuote] = useState("0");
  const [lpWidth, setLpWidth] = useState("2");
  const [positionId, setPositionId] = useState("");
  const [removeBps, setRemoveBps] = useState("10000");

  const correctNetwork = chainId === CHAIN_ID;

  const api = useCallback(async (body: Record<string, unknown>): Promise<ApiResult> => {
    const response = await fetch("/api/almm/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, account }),
    });
    const result = await response.json() as ApiResult;
    if (!response.ok || !result.ok) throw new Error(result.error || "Request failed");
    return result;
  }, [account]);

  async function connectWallet() {
    if (!window.ethereum) {
      setStatus("Wallet tidak ditemukan. Buka aplikasi melalui browser wallet.");
      return;
    }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const raw = await window.ethereum.request({ method: "eth_chainId" }) as string;
      const id = Number(BigInt(raw));
      setAccount(accounts[0] ?? "");
      setChainId(id);
      setStatus(id === CHAIN_ID ? "Terhubung ke GIWA Sepolia" : "Wallet terhubung — ganti jaringan ke GIWA Sepolia");
    } catch {
      setStatus("Koneksi wallet dibatalkan atau gagal.");
    }
  }

  async function refreshWallet() {
    if (!window.ethereum) throw new Error("Wallet tidak ditemukan.");
    const accounts = await window.ethereum.request({ method: "eth_accounts" }) as string[];
    const raw = await window.ethereum.request({ method: "eth_chainId" }) as string;
    const id = Number(BigInt(raw));
    if (!accounts[0]) throw new Error("Hubungkan wallet terlebih dahulu.");
    if (id !== CHAIN_ID) throw new Error("Pilih jaringan GIWA Sepolia (Chain ID 91342) di wallet.");
    setAccount(accounts[0]);
    setChainId(id);
    return accounts[0];
  }

  async function waitReceipt(hash: string) {
    if (!window.ethereum) throw new Error("Wallet provider tidak tersedia.");
    setNotice(`Menunggu konfirmasi transaksi ${hash.slice(0, 10)}…`);
    for (let i = 0; i < 120; i += 1) {
      const receipt = await window.ethereum.request({
        method: "eth_getTransactionReceipt", params: [hash],
      }) as { status?: string; blockNumber?: string } | null;
      if (receipt) {
        if (receipt.status !== "0x1") {
          setHistory(items => items.map(item => item.hash === hash ? { ...item, status: "failed" } : item));
          throw new Error(`Transaksi gagal/revert: ${EXPLORER_TX(hash)}`);
        }
        setHistory(items => items.map(item => item.hash === hash ? { ...item, label: "Confirmed", status: "confirmed" } : item));
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 2500));
    }
    throw new Error(`Konfirmasi belum terlihat. Periksa hash ini sebelum mencoba lagi: ${EXPLORER_TX(hash)}`);
  }

  async function sendTransaction(tx: Tx, label: string) {
    if (!window.ethereum) throw new Error("Wallet provider tidak tersedia.");
    const from = await refreshWallet();
    const params: Record<string, string> = { from, to: tx.to, data: tx.data };
    if (tx.value && tx.value !== "0") params.value = tx.value;
    // Simulate the exact call immediately before requesting a wallet signature.
    await window.ethereum.request({ method: "eth_call", params: [params, "latest"] });
    const hash = await window.ethereum.request({ method: "eth_sendTransaction", params: [params] }) as string;
    setHistory(items => [{ label, hash, status: "pending" as const }, ...items].slice(0, 8));
    await waitReceipt(hash);
    return hash;
  }

  async function executePlan(result: ApiResult, label: string) {
    const approvals = result.approvalTransactions ?? [];
    const transactions = result.transactions ?? (result.transaction ? [result.transaction] : []);
    if (transactions.length === 0) throw new Error("Rencana transaksi tidak lengkap.");
    const confirmation = window.confirm(
      `${label}\n\nJaringan: GIWA Sepolia\nApproval yang diperlukan: ${approvals.length}\nTransaksi utama: 1\n\nWallet akan meminta konfirmasi untuk setiap transaksi. Lanjutkan?`,
    );
    if (!confirmation) return;
    for (let i = 0; i < approvals.length; i += 1) {
      await sendTransaction(approvals[i]!, `Token approval ${i + 1}/${approvals.length}`);
    }
    // Always simulate again after approvals; never rely on a pre-approval simulation.
    for (let i = 0; i < transactions.length; i += 1) {
      await sendTransaction(transactions[i]!, transactions.length > 1 ? `${label} (${i + 1}/${transactions.length})` : label);
    }
    setNotice(`${label} berhasil dikonfirmasi di GIWA Sepolia.`);
  }

  async function runAction(label: string, work: () => Promise<void>) {
    setBusy(true); setError(""); setNotice(""); setLastResult(null);
    try { await refreshWallet(); await work(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan."); }
    finally { setBusy(false); }
  }

  async function inspectPool(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("Inspect pool", async () => {
      const response = await fetch(`/api/almm/pool?pool=${encodeURIComponent(poolAddress.trim())}`);
      const data = await response.json() as ApiResult;
      if (!response.ok || !data.ok) throw new Error(data.error || "Pool lookup gagal.");
      setPoolData(data); setLastResult(data);
    });
  }

  async function loadMyPositions() {
    await runAction("Load ALMM positions", async () => {
      const owner = await refreshWallet();
      const found: OwnedPosition[] = [];
      let fromBlock: string | undefined;
      let complete = false;
      for (let page = 0; page < 100; page += 1) {
        const params = new URLSearchParams({ owner });
        if (fromBlock) params.set("fromBlock", fromBlock);
        const response = await fetch(`/api/almm/positions?${params.toString()}`);
        const data = await response.json() as {
          ok: boolean; error?: string; positions?: OwnedPosition[]; nextFromBlock?: string | null;
        };
        if (!response.ok || !data.ok) throw new Error(data.error || "Gagal memuat posisi LP.");
        found.push(...(data.positions ?? []));
        if (!data.nextFromBlock) { complete = true; break; }
        fromBlock = data.nextFromBlock;
      }
      if (!complete) throw new Error("Pemindaian belum selesai. Coba lagi setelah beberapa saat.");
      setOwnedPositions(found);
      setPositionsLoaded(true);
      setNotice(found.length ? `Ditemukan ${found.length} posisi LP milik wallet.` : "Belum ada posisi ALMM yang ditemukan untuk wallet ini.");
    });
  }

  async function quoteSwap() {
    await runAction("Quote swap", async () => {
      const result = await api({ action: "quote", pool: swapPool, direction: swapDirection, amountIn: swapAmount });
      setSwapQuote(result); setLastResult(result);
    });
  }

  async function swapTokens() {
    await runAction("Swap", async () => {
      const result = await api({ action: "swap", pool: swapPool, direction: swapDirection, amountIn: swapAmount });
      setSwapQuote(result); setLastResult(result);
      await executePlan(result, "Swap ALMM");
    });
  }

  async function createPool(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("Create pool", async () => {
      const result = await api({ action: "create-pool", baseToken, quoteToken, binStepBps: Number(binStep), activeId: Number(activeId) });
      setLastResult(result);
      await executePlan(result, "Create ALMM pool");
      if (result.predictedPool) setPoolAddress(String(result.predictedPool));
    });
  }

  async function createPosition(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("Create position", async () => {
      const result = await api({ action: "create-position", pool: lpPool, baseAmount: lpBase, quoteAmount: lpQuote, width: Number(lpWidth) });
      setLastResult(result);
      await executePlan(result, "Create ALMM liquidity position");
    });
  }

  async function addLiquidity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("Add liquidity", async () => {
      const result = await api({ action: "add-liquidity", pool: lpPool, tokenId: positionId, baseAmount: lpBase, quoteAmount: lpQuote });
      setLastResult(result);
      await executePlan(result, "Add ALMM liquidity");
    });
  }

  async function removeLiquidity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction("Remove liquidity", async () => {
      const result = await api({ action: "remove-liquidity", pool: lpPool, tokenId: positionId, shareBps: Number(removeBps) });
      setLastResult(result);
      await executePlan(result, "Remove ALMM liquidity");
    });
  }

  return (
    <main className="shell">
      <nav className="nav">
        <a className="brand" href="/">PLAY<span>SWAP</span></a>
        <div className="navRight">
          <span className="network"><i className={correctNetwork ? "live" : ""} /> GIWA SEPOLIA</span>
          <button className="connect" onClick={connectWallet}>
            {account ? account.slice(0, 6) + "..." + account.slice(-4) : "Connect wallet"}
          </button>
        </div>
      </nav>

      <section className="hero">
        <div className="eyebrow">AMMORA ALMM · GIWA SEPOLIA · TESTNET</div>
        <h1>Liquidity<br /><span>in motion.</span></h1>
        <p>Swap tokens, create pools and manage liquidity positions on GIWA Sepolia.</p>
      </section>

      <section className="workspace">
        <div className="mainPanel">
          <div className="tabs" role="tablist" aria-label="Play Swap sections">
            {(["swap", "pools", "create", "liquidity"] as Tab[]).map(item => (
              <button key={item} className={tab === item ? "tab active" : "tab"} onClick={() => setTab(item)}>
                {item === "create" ? "Create pool" : item === "liquidity" ? "Liquidity" : item[0]!.toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>

          {tab === "swap" && <div className="panelBody">
            <div className="sectionHead"><div><span className="eyebrow">ALMM TRADING</span><h2>Swap tokens</h2></div><span className="pill">TESTNET</span></div>
            <form className="preflightForm" onSubmit={e => { e.preventDefault(); void quoteSwap(); }}>
              <label>ALMM pool address<input value={swapPool} onChange={e => setSwapPool(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
              <label>Sell direction<select value={swapDirection} onChange={e => setSwapDirection(e.target.value)}><option value="quote-for-base">Sell quote → Buy base</option><option value="base-for-quote">Sell base → Buy quote</option></select></label>
              <label>Amount in<input value={swapAmount} onChange={e => setSwapAmount(e.target.value)} inputMode="decimal" placeholder="1.0" required /></label>
              <button className="actionButton secondaryButton" type="submit" disabled={busy}>Get quote</button>
              <button className="actionButton" type="button" disabled={busy || !swapQuote} onClick={() => void swapTokens()}>Confirm swap</button>
            </form>
            {swapQuote && <div className="resultBox success">
              <strong>Quote ready</strong>
              <div className="detail"><span>Input</span><strong>{String(swapQuote.amountIn ?? "—")}</strong></div>
              <div className="detail"><span>Estimated output (raw units)</span><strong>{String(swapQuote.amountOut ?? (swapQuote.quote as Record<string, unknown> | undefined)?.amountOut ?? "—")}</strong></div>
              <div className="detail"><span>Unfilled input (raw units)</span><strong>{String(swapQuote.amountInLeft ?? "—")}</strong></div>
              <p>Quote is indicative and can change before execution. Confirm each wallet request carefully.</p>
            </div>}
            <p className="notice">Swap is only enabled after an SDK quote and simulation. Slippage protection is set to 50 bps (0.5%).</p>
          </div>}

          {tab === "pools" && <div className="panelBody">
            <div className="sectionHead"><div><span className="eyebrow">ALMM MARKETS</span><h2>Pool explorer</h2></div><span className="pill">READ ONLY</span></div>
            <p className="notice">Inspect an ALMM pool address on GIWA Sepolia. Reads do not prove the pool was deployed by the reviewed factory.</p>
            <form className="preflightForm" onSubmit={inspectPool}>
              <label>ALMM pool address<input value={poolAddress} onChange={e => setPoolAddress(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
              <button className="actionButton" type="submit" disabled={busy}>{busy ? "Reading..." : "Inspect pool"}</button>
            </form>
            {poolData?.ok && <div className="resultBox success">
              <strong>{poolData.pair?.base.symbol} / {poolData.pair?.quote.symbol}</strong>
              <div className="detail"><span>Bin step</span><strong>{String(poolData.binStepBps)} bps</strong></div>
              <div className="detail"><span>Active bin</span><strong>{String(poolData.activeId)}</strong></div>
              <div className="detail"><span>Current fee</span><strong>{String(poolData.currentFeeBps)} bps</strong></div>
              <div className="detail"><span>Active base reserve</span><strong>{poolData.reserves?.base}</strong></div>
              <div className="detail"><span>Active quote reserve</span><strong>{poolData.reserves?.quote}</strong></div>
              <div className="addressText">{String(poolData.pool)}</div>
            </div>}
          </div>}

          {tab === "create" && <div className="panelBody">
            <div className="sectionHead"><div><span className="eyebrow">AMMORA ALMM</span><h2>Create pool</h2></div><span className="pill">ON-CHAIN</span></div>
            <div className="noticeBlock"><strong>Review before signing</strong><p>Creates a pool for two ERC-20 tokens. The Factory preflight and transaction simulation run before your wallet asks for confirmation.</p></div>
            <form className="preflightForm" onSubmit={createPool}>
              <label>Base token address<input value={baseToken} onChange={e => setBaseToken(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
              <label>Quote token address<input value={quoteToken} onChange={e => setQuoteToken(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
              <div className="formGrid">
                <label>Bin step (bps)<input type="number" min="1" max="10000" value={binStep} onChange={e => setBinStep(e.target.value)} required /></label>
                <label>Active ID<input type="number" value={activeId} onChange={e => setActiveId(e.target.value)} required /></label>
              </div>
              <button className="actionButton" type="submit" disabled={busy}>{busy ? "Preparing..." : "Create pool"}</button>
            </form>
          </div>}

          {tab === "liquidity" && <div className="panelBody">
            <div className="sectionHead"><div><span className="eyebrow">LP POSITIONS</span><h2>Manage liquidity</h2></div><span className="pill">ALMM</span></div>
            <button className="actionButton secondaryButton" type="button" onClick={() => void loadMyPositions()} disabled={busy || !account}>Find my positions</button>
            {positionsLoaded && <div className="positionList">
              {ownedPositions.length === 0 && <p className="notice">No ALMM positions found for this wallet.</p>}
              {ownedPositions.map(position => <div className="positionItem" key={position.tokenId}>
                <div>
                  <strong>Position #{position.tokenId}</strong>
                  <div className="addressText">{position.pool}</div>
                  <p className="positionBins">Bins {position.lowerBinId} to {position.upperBinId}</p>
                </div>
                <button className="smallAction" type="button" onClick={() => { setLpPool(position.pool); setPositionId(position.tokenId); }}>Use position</button>
              </div>)}
            </div>}
            <form className="preflightForm" onSubmit={createPosition}>
              <label>Pool address<input value={lpPool} onChange={e => setLpPool(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
              <div className="formGrid">
                <label>Base amount<input value={lpBase} onChange={e => setLpBase(e.target.value)} inputMode="decimal" required /></label>
                <label>Quote amount<input value={lpQuote} onChange={e => setLpQuote(e.target.value)} inputMode="decimal" required /></label>
              </div>
              <label>Range width (bins each side)<input type="number" min="1" max="20" value={lpWidth} onChange={e => setLpWidth(e.target.value)} required /></label>
              <button className="actionButton" type="submit" disabled={busy}>Create liquidity position</button>
            </form>
            <div className="divider" />
            <form className="preflightForm" onSubmit={addLiquidity}>
              <h3>Add to existing position</h3>
              <label>Position NFT ID<input value={positionId} onChange={e => setPositionId(e.target.value)} inputMode="numeric" placeholder="123" required /></label>
              <div className="formGrid">
                <label>Base amount<input value={lpBase} onChange={e => setLpBase(e.target.value)} inputMode="decimal" required /></label>
                <label>Quote amount<input value={lpQuote} onChange={e => setLpQuote(e.target.value)} inputMode="decimal" required /></label>
              </div>
              <button className="actionButton" type="submit" disabled={busy}>Add liquidity</button>
            </form>
            <div className="divider" />
            <form className="preflightForm" onSubmit={removeLiquidity}>
              <h3>Remove liquidity</h3>
              <label>Share to withdraw (bps)<input type="number" min="1" max="10000" value={removeBps} onChange={e => setRemoveBps(e.target.value)} required /></label>
              <p className="notice">10000 bps = 100%. Position NFT ID is used from the field above.</p>
              <button className="actionButton dangerButton" type="submit" disabled={busy}>Remove liquidity</button>
            </form>
          </div>}

          {error && <div className="resultBox error" role="alert"><strong>Action gagal</strong><p>{error}</p></div>}
          {notice && <div className="resultBox success" role="status"><strong>Status</strong><p>{notice}</p></div>}
          {lastResult?.predictedPool && <div className="resultBox success"><strong>Predicted pool address</strong><div className="addressText">{String(lastResult.predictedPool)}</div></div>}
          {history.length > 0 && <div className="panelBody history">
            <div className="sectionHead"><h3>Recent transactions</h3><span className="pill">LOCAL SESSION</span></div>
            {history.map((item, i) => <div className="detail" key={item.hash + i}><span>{item.label} · {item.status}</span><a href={EXPLORER_TX(item.hash)} target="_blank" rel="noreferrer">{item.hash.slice(0, 8)}…{item.hash.slice(-6)} ↗</a></div>)}
          </div>}
        </div>

        <aside className="infoCard">
          <span className="eyebrow">NETWORK STATUS</span>
          <h3>{correctNetwork ? "GIWA Sepolia connected" : "Connect your wallet"}</h3>
          <p>{status}</p>
          <div className="divider" />
          <div className="detail"><span>Network</span><strong>GIWA Sepolia</strong></div>
          <div className="detail"><span>Chain ID</span><strong>91342</strong></div>
          <div className="detail"><span>SDK</span><strong>0.3.9</strong></div>
          <div className="detail"><span>Wallet</span><strong>{account ? account.slice(0, 6) + "…" + account.slice(-4) : "Not connected"}</strong></div>
          <div className="divider" />
          <span className="eyebrow">EXPLORER</span>
          <a className="explorerLink" href={EXPLORER} target="_blank" rel="noreferrer">Open GIWA Sepolia explorer ↗</a>
          {account && <a className="explorerLink" href={EXPLORER_ADDRESS(account)} target="_blank" rel="noreferrer">View wallet on explorer ↗</a>}
          <div className="divider" />
          <p className="notice">Testnet only. Never share a private key or recovery phrase. Review each wallet prompt, token, amount and contract address.</p>
        </aside>
      </section>

      <footer><span>PLAY SWAP</span><span>AMMORA ALMM · GIWA SEPOLIA TESTNET</span></footer>
    </main>
  );
}
