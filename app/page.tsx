"use client";

import { useState } from "react";

const CHAIN_ID = 91342;
const TAMM = "0x10B3Cc2fc981277Ada576891CF649D0ABA768B06";
const WETH = "0x4200000000000000000000000000000000000006";
const EXPLORER = "https://sepolia-explorer.giwa.io";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

type Tab = "swap" | "pools" | "create";

export default function Home() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState("Wallet not connected");
  const [tab, setTab] = useState<Tab>("swap");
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

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(TAMM);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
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
        <div className="eyebrow">AMMORA ALMM · GIWA SEPOLIA</div>
        <h1>Trade the<br /><span>testnet.</span></h1>
        <p>A community-built interface for exploring Ammora liquidity markets.</p>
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
              <div className="sectionHead"><div><span className="eyebrow">TRADE</span><h2>Token swap</h2></div><span className="pill">TESTNET</span></div>
              <div className="assetBox">
                <div className="assetLabel">You pay</div>
                <div className="assetRow"><span className="amountPlaceholder">—</span><span className="token">WETH</span></div>
                <div className="assetFoot">Wrapped native asset · GIWA Sepolia</div>
              </div>
              <div className="switchIcon">↓</div>
              <div className="assetBox">
                <div className="assetLabel">You receive</div>
                <div className="assetRow"><span className="amountPlaceholder">—</span><span className="token">TAMM</span></div>
                <div className="assetFoot">Token pair route has not been verified</div>
              </div>
              <button className="actionButton" disabled>Swap unavailable</button>
              <p className="notice">Swap execution is not enabled. The exact ALMM pool, supported quote asset and live route must be verified before any transaction feature is added.</p>
            </div>
          )}

          {tab === "pools" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">LIQUIDITY</span><h2>Pool explorer</h2></div><span className="pill">READ ONLY</span></div>
              <div className="emptyState"><div className="emptyIcon">◫</div><h3>Pool data not connected</h3><p>Pool listings will appear here after the official GIWA Sepolia ALMM Factory and read provider are verified.</p></div>
              <div className="assetBox compact">
                <div className="assetLabel">Candidate pair</div>
                <div className="pairLine"><strong>TAMM</strong><span>/</span><strong>WETH</strong></div>
                <div className="assetFoot">Candidate only · not a confirmed pool</div>
              </div>
            </div>
          )}

          {tab === "create" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">ALMM</span><h2>Create a pool</h2></div><span className="pill">PRE-FLIGHT</span></div>
              <div className="noticeBlock"><strong>Deployment verification required</strong><p>The SDK preflight must confirm that the Factory supports both assets, the selected bin step is allowed, and the pair does not already exist. No pool transaction is submitted from this interface.</p></div>
              <div className="detail"><span>Base token</span><strong>TAMM</strong></div>
              <div className="addressText">{TAMM}</div>
              <div className="detail"><span>Quote token</span><strong>WETH</strong></div>
              <div className="addressText">{WETH}</div>
              <button className="actionButton" disabled>Pre-flight not yet available</button>
              <p className="notice">Native ETH used for gas is not the same asset as ERC-20 WETH. The candidate pair is not represented as approved or supported.</p>
            </div>
          )}
        </div>

        <aside className="infoCard">
          <span className="eyebrow">NETWORK STATUS</span>
          <h3>{correctNetwork ? "GIWA Sepolia connected" : "Connect to get started"}</h3>
          <p>{status}</p>
          <div className="divider" />
          <div className="detail"><span>Network</span><strong>GIWA Sepolia</strong></div>
          <div className="detail"><span>Chain ID</span><strong>91342</strong></div>
          <div className="detail"><span>Ammora SDK</span><strong>0.3.9</strong></div>
          <div className="detail"><span>Trading</span><strong className="pending">Disabled</strong></div>
          <div className="divider" />
          <span className="eyebrow">TOKEN WATCH</span>
          <div className="tokenWatch"><strong>TAMM</strong><span>Test token</span></div>
          <div className="addressText">{TAMM}</div>
          <button className="copyButton" onClick={copyAddress}>{copied ? "Copied" : "Copy token address"}</button>
          <a className="explorerLink" href={`${EXPLORER}/token/${TAMM}`} target="_blank" rel="noreferrer">View TAMM on explorer ↗</a>
        </aside>
      </section>

      <footer><span>PLAY SWAP</span><span>GIWA SEPOLIA · TESTNET ONLY</span></footer>
    </main>
  );
}
