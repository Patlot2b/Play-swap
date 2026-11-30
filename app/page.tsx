"use client";

import { useState } from "react";

const CHAIN_ID = 91342;
const EXPLORER = "https://sepolia-explorer.giwa.io";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

type Tab = "swap" | "pools" | "create";
type Preflight = {
  ok: boolean; error?: string; chainId?: number; factory?: string;
  base?: { address: string; symbol: string; decimals: number };
  quote?: { address: string; symbol: string; decimals: number };
  binStepBps?: number; activeId?: number; predictedPool?: string; note?: string;
};
type PoolData = {
  ok: boolean; error?: string; chainId?: number; pool?: string;
  pair?: { base: { address: string; symbol: string; decimals: number }; quote: { address: string; symbol: string; decimals: number } };
  binStepBps?: number; activeId?: number; currentFeeBps?: number; status?: string;
  reserves?: { base: string; quote: string; totalShares: string };
};

export default function Home() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState("Wallet not connected");
  const [tab, setTab] = useState<Tab>("pools");
  const [baseToken, setBaseToken] = useState("");
  const [quoteToken, setQuoteToken] = useState("");
  const [binStep, setBinStep] = useState("25");
  const [activeId, setActiveId] = useState("0");
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  const [checking, setChecking] = useState(false);
  const [poolAddress, setPoolAddress] = useState("");
  const [poolData, setPoolData] = useState<PoolData | null>(null);
  const [poolLoading, setPoolLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function connectWallet() {
    if (!window.ethereum) {
      setStatus("No wallet detected. Open Play Swap in a wallet-enabled browser.");
      return;
    }
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      const raw = (await window.ethereum.request({ method: "eth_chainId" })) as string;
      const id = Number(BigInt(raw));
      setAccount(accounts[0] ?? "");
      setChainId(id);
      setStatus(id === CHAIN_ID ? "Connected to GIWA Sepolia" : "Connected — switch to GIWA Sepolia");
    } catch {
      setStatus("Wallet connection was cancelled or failed.");
    }
  }

  async function runPreflight(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecking(true);
    setPreflight(null);
    try {
      const response = await fetch("/api/almm/preflight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseToken, quoteToken, binStepBps: binStep, activeId }),
      });
      setPreflight(await response.json() as Preflight);
    } catch {
      setPreflight({ ok: false, error: "Tidak dapat menghubungi layanan preflight. Coba lagi nanti." });
    } finally {
      setChecking(false);
    }
  }

  async function inspectPool(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPoolLoading(true);
    setPoolData(null);
    try {
      const response = await fetch(`/api/almm/pool?pool=${encodeURIComponent(poolAddress.trim())}`);
      setPoolData(await response.json() as PoolData);
    } catch {
      setPoolData({ ok: false, error: "Tidak dapat membaca data pool. Periksa koneksi dan coba lagi." });
    } finally {
      setPoolLoading(false);
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setStatus("Clipboard access is unavailable in this browser.");
    }
  }

  const correctNetwork = chainId === CHAIN_ID;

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
        <div className="eyebrow">POWERED BY AMMORA SDK · GIWA SEPOLIA</div>
        <h1>Liquidity<br /><span>in motion.</span></h1>
        <p>Play Swap is an independent interface built around Ammora ALMM.</p>
      </section>

      <section className="workspace">
        <div className="mainPanel">
          <div className="tabs" role="tablist" aria-label="Play Swap sections">
            <button className={tab === "swap" ? "tab active" : "tab"} onClick={() => setTab("swap")}>Swap</button>
            <button className={tab === "pools" ? "tab active" : "tab"} onClick={() => setTab("pools")}>Pools</button>
            <button className={tab === "create" ? "tab active" : "tab"} onClick={() => setTab("create")}>Create pool</button>
          </div>

          {tab === "swap" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">ALMM TRADING</span><h2>Swap tokens</h2></div><span className="pill">COMING NEXT</span></div>
              <div className="emptyState"><div className="emptyIcon">⇄</div><h3>Swap route not connected</h3><p>Swap quotes and transaction planning will be added after pool discovery and the official route checks are verified.</p></div>
              <p className="notice">This screen is read-only. It does not request token approvals or submit swap transactions.</p>
            </div>
          )}

          {tab === "pools" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">ALMM MARKETS</span><h2>Pool explorer</h2></div><span className="pill">READ ONLY</span></div>
              <p className="notice">Enter a pool address on GIWA Sepolia to inspect its ALMM state. This lookup does not prove the pool is factory-approved.</p>
              <form className="preflightForm" onSubmit={inspectPool}>
                <label>ALMM pool address<input value={poolAddress} onChange={e => setPoolAddress(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
                <button className="actionButton" type="submit" disabled={poolLoading}>{poolLoading ? "Reading pool state..." : "Inspect pool"}</button>
              </form>
              {poolData && (
                <div className={poolData.ok ? "resultBox success" : "resultBox error"}>
                  <strong>{poolData.ok ? "Pool state loaded" : "Pool lookup failed"}</strong>
                  {poolData.error && <p>{poolData.error}</p>}
                  {poolData.ok && poolData.pair && poolData.reserves && (
                    <>
                      <h3>{poolData.pair.base.symbol} / {poolData.pair.quote.symbol}</h3>
                      <div className="detail"><span>Chain ID</span><strong>{poolData.chainId}</strong></div>
                      <div className="detail"><span>Bin step</span><strong>{poolData.binStepBps} bps</strong></div>
                      <div className="detail"><span>Active bin ID</span><strong>{poolData.activeId}</strong></div>
                      <div className="detail"><span>Current fee</span><strong>{poolData.currentFeeBps} bps</strong></div>
                      <div className="detail"><span>Pool status</span><strong>{poolData.status}</strong></div>
                      <div className="divider" />
                      <div className="detail"><span>Active-bin {poolData.pair.base.symbol}</span><strong>{poolData.reserves.base}</strong></div>
                      <div className="detail"><span>Active-bin {poolData.pair.quote.symbol}</span><strong>{poolData.reserves.quote}</strong></div>
                      <div className="detail"><span>Total bin shares</span><strong>{poolData.reserves.totalShares}</strong></div>
                      <div className="addressText">{poolData.pool}</div>
                      <button className="copyButton" type="button" onClick={() => poolData.pool && copyText(poolData.pool)}>{copied ? "Copied" : "Copy pool address"}</button>
                      <p>Raw reserve amounts are shown in base units. Verify pool provenance before relying on this data for transactions.</p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "create" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">AMMORA ALMM</span><h2>Pool preflight</h2></div><span className="pill">READ ONLY</span></div>
              <div className="noticeBlock"><strong>Check compatibility before creating a pool</strong><p>Enter two ERC-20 token addresses on GIWA Sepolia. Ammora SDK runs its pool-creation preflight and returns a predicted pool address if the pair passes.</p></div>
              <form className="preflightForm" onSubmit={runPreflight}>
                <label>Base token address<input value={baseToken} onChange={e => setBaseToken(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
                <label>Quote token address<input value={quoteToken} onChange={e => setQuoteToken(e.target.value)} placeholder="0x..." required spellCheck={false} /></label>
                <div className="formGrid">
                  <label>Bin step (bps)<input type="number" min="1" max="10000" step="1" value={binStep} onChange={e => setBinStep(e.target.value)} required /></label>
                  <label>Active ID<input type="number" step="1" value={activeId} onChange={e => setActiveId(e.target.value)} required /></label>
                </div>
                <button className="actionButton" type="submit" disabled={checking}>{checking ? "Checking with Ammora SDK..." : "Run ALMM preflight"}</button>
              </form>
              {preflight && (
                <div className={preflight.ok ? "resultBox success" : "resultBox error"}>
                  <strong>{preflight.ok ? "SDK preflight passed" : "Preflight could not pass"}</strong>
                  {preflight.error && <p>{preflight.error}</p>}
                  {preflight.ok && (
                    <>
                      <div className="detail"><span>Chain ID</span><strong>{preflight.chainId}</strong></div>
                      <div className="detail"><span>Factory</span><strong>{preflight.factory?.slice(0, 10)}…{preflight.factory?.slice(-6)}</strong></div>
                      <div className="detail"><span>Pair</span><strong>{preflight.base?.symbol} / {preflight.quote?.symbol}</strong></div>
                      <div className="detail"><span>Bin step</span><strong>{preflight.binStepBps} bps</strong></div>
                      <div className="addressText">{preflight.predictedPool}</div>
                      <button className="copyButton" type="button" onClick={() => preflight.predictedPool && copyText(preflight.predictedPool)}>{copied ? "Copied" : "Copy predicted pool"}</button>
                      <p>{preflight.note}</p>
                    </>
                  )}
                </div>
              )}
              <p className="notice">This check does not create a pool, prepare a wallet transaction, or move tokens. Native ETH is not an ERC-20 address in this form.</p>
            </div>
          )}
        </div>

        <aside className="infoCard">
          <span className="eyebrow">NETWORK STATUS</span>
          <h3>{correctNetwork ? "GIWA Sepolia connected" : "Connect your wallet"}</h3>
          <p>{status}</p>
          <div className="divider" />
          <div className="detail"><span>Network</span><strong>GIWA Sepolia</strong></div>
          <div className="detail"><span>Chain ID</span><strong>91342</strong></div>
          <div className="detail"><span>SDK</span><strong>0.3.9</strong></div>
          <div className="detail"><span>Pool explorer</span><strong className="pending">Read only</strong></div>
          <div className="detail"><span>Pool creation</span><strong className="pending">Preflight only</strong></div>
          <div className="detail"><span>Swap execution</span><strong className="pending">Disabled</strong></div>
          <div className="divider" />
          <span className="eyebrow">EXPLORER</span>
          <a className="explorerLink" href={EXPLORER} target="_blank" rel="noreferrer">Open GIWA Sepolia explorer ↗</a>
        </aside>
      </section>

      <footer><span>PLAY SWAP</span><span>AMMORA ALMM · TESTNET</span></footer>
    </main>
  );
}
