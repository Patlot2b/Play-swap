"use client";

import { useState } from "react";

const CHAIN_ID = 91342;
const TAMM = "0x10B3Cc2fc981277Ada576891CF649D0ABA768B06";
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
        <h1>Explore the<br /><span>testnet.</span></h1>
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
              <div className="sectionHead"><div><span className="eyebrow">TRADE VIEW</span><h2>Token pair</h2></div><span className="pill">TESTNET</span></div>
              <div className="assetBox">
                <div className="assetLabel">Base token</div>
                <div className="assetRow"><span className="amountPlaceholder">TAMM</span><span className="token">ERC-20</span></div>
                <div className="assetFoot">GIWA Sepolia token</div>
              </div>
              <div className="switchIcon">↕</div>
              <div className="assetBox">
                <div className="assetLabel">Quote asset</div>
                <div className="assetRow"><span className="amountPlaceholder">Not verified</span><span className="token">TBD</span></div>
                <div className="assetFoot">Native ETH / wrapped asset support must be checked against the selected ALMM deployment.</div>
              </div>
              <button className="actionButton" disabled>Read-only preview</button>
              <p className="notice">This interface does not submit swaps or request token approvals. The pair, quote-asset policy and supported route have not yet been verified.</p>
            </div>
          )}

          {tab === "pools" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">LIQUIDITY</span><h2>Pool explorer</h2></div><span className="pill">READ ONLY</span></div>
              <div className="emptyState"><div className="emptyIcon">◫</div><h3>Pool data not connected</h3><p>Pool listings will appear here after the official GIWA Sepolia ALMM Factory and read provider are verified.</p></div>
              <div className="assetBox compact">
                <div className="assetLabel">Candidate asset</div>
                <div className="pairLine"><strong>TAMM</strong><span>·</span><strong>Quote asset pending</strong></div>
                <div className="assetFoot">No existing pool is confirmed by this interface</div>
              </div>
            </div>
          )}

          {tab === "create" && (
            <div className="panelBody">
              <div className="sectionHead"><div><span className="eyebrow">ALMM</span><h2>Pool readiness</h2></div><span className="pill">PREFLIGHT</span></div>
              <div className="noticeBlock"><strong>Deployment verification required</strong><p>ALMM pool creation requires the correct GIWA Sepolia deployment, a supported pair, an allowed bin step and a check that a pool does not already exist. This screen is read-only and does not prepare a wallet transaction.</p></div>
              <div className="detail"><span>Base token</span><strong>TAMM</strong></div>
              <div className="addressText">{TAMM}</div>
              <div className="detail"><span>Quote asset</span><strong>Not verified</strong></div>
              <div className="detail"><span>Factory / Config</span><strong>Not verified</strong></div>
              <button className="actionButton" disabled>Read-only mode</button>
              <p className="notice">Native ETH for gas and an ERC-20 quote token are different asset types. No WETH address is assumed or hard-coded.</p>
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
          <div className="detail"><span>App mode</span><strong className="pending">Read only</strong></div>
          <div className="divider" />
          <span className="eyebrow">TOKEN INFO</span>
          <div className="tokenWatch"><strong>TAMM</strong><span>GIWA Sepolia</span></div>
          <div className="addressText">{TAMM}</div>
          <button className="copyButton" onClick={copyAddress}>{copied ? "Copied" : "Copy token address"}</button>
          <a className="explorerLink" href={`${EXPLORER}/token/${TAMM}`} target="_blank" rel="noreferrer">View TAMM on explorer ↗</a>
        </aside>
      </section>

      <footer><span>PLAY SWAP</span><span>GIWA SEPOLIA · READ ONLY</span></footer>
    </main>
  );
}
