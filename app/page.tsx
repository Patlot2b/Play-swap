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
  ok: boolean;
  error?: string;
  mode?: string;
  chainId?: number;
  factory?: string;
  base?: { address: string; symbol: string; decimals: number };
  quote?: { address: string; symbol: string; decimals: number };
  binStepBps?: number;
  activeId?: number;
  predictedPool?: string;
  transactionPrepared?: boolean;
  transactionSent?: boolean;
  note?: string;
};

export default function Home() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState("Wallet not connected");
  const [tab, setTab] = useState<Tab>("create");
  const [baseToken, setBaseToken] = useState("");
  const [quoteToken, setQuoteToken] = useState("");
  const [binStep, setBinStep] = useState("25");
  const [activeId, setActiveId] = useState("0");
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  const [checking, setChecking] = useState(false);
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
      const result = (await response.json()) as Preflight;
      setPreflight(result);
    } catch {
      setPreflight({ ok: false, error: "Tidak dapat menghubungi layanan preflight. Coba lagi nanti." });
    } finally {
      setChecking(false);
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
              <div className="emptyState"><div className="emptyIcon">⇄</div><h3>Swap route not connected</h3><p>Swap quotes and transaction planning will be enabled after a verified ALMM pool is discovered and the SDK route checks are connected.</p></div>
              <p className="notice">No token approvals or swap transactions can be submitted from this screen yet.</p>
            </div>
          )}

          {tab === "pools" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">ALMM MARKETS</span><h2>Pool explorer</h2></div><span className="pill">COMING NEXT</span></div>
              <div className="emptyState"><div className="emptyIcon">◫</div><h3>Pool index not connected</h3><p>The next integration step is a read-only pool registry and pool-state viewer using the verified Ammora deployment.</p></div>
            </div>
          )}

          {tab === "create" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">AMMORA ALMM</span><h2>Pool preflight</h2></div><span className="pill">READ ONLY</span></div>
              <div className="noticeBlock"><strong>Check compatibility before creating a pool</strong><p>Enter two ERC-20 token addresses on GIWA Sepolia. Ammora SDK will run its pool-creation preflight and return the predicted pool address if the pair passes.</p></div>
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
              <p className="notice">This check does not create a pool, prepare a wallet transaction, or move tokens. Native ETH is not accepted as an ERC-20 address in this form.</p>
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
