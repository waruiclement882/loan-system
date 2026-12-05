"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "../components/Layout";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";
const money = (n: any) => "KSh " + (parseFloat(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const when = (d: any) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "-");
type Msg = { type: "ok" | "err"; text: string } | null;

export default function ImPaymentsPage() {
  const router = useRouter();
  const [data, setData] = useState<any>({ transactions: [], unparsed: [], stats: null });
  const [tab, setTab] = useState("all");
  const [msg, setMsg] = useState<Msg>(null);
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
  const auth = { Authorization: "Bearer " + token };

  const load = async () => {
    try {
      const d = await fetch(`${API}/api/im/inbox`, { headers: auth }).then(r => r.json());
      if (d.error) setMsg({ type: "err", text: d.error }); else setData(d);
    } catch { setMsg({ type: "err", text: "Failed to load" }); }
  };

  useEffect(() => {
    if (!token) { router.push("/login"); return; }
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!["admin", "super_admin", "branch_admin", "cashier", "cfo"].includes(user.role)) { router.push("/dashboard"); return; }
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  const verify = async (t: any) => {
    if (!confirm(`Check the I&M app or statement. Does reference ${t.reference} for ${money(t.amount)} from ${t.payer} appear there?`)) return;
    const d = await fetch(`${API}/api/im/verify/${t.id}`, { method: "POST", headers: auth }).then(r => r.json());
    setMsg(d.error ? { type: "err", text: d.error } : { type: "ok", text: d.message });
    load();
  };

  const s = data.stats;
  const state = (t: any) => (t.status === "received" && !t.loan_id ? "Waiting to match" : t.status === "processed" ? "Matched" : t.status);
  const shown = data.transactions.filter((t: any) =>
    tab === "unverified" ? !t.verified : tab === "waiting" ? (t.status === "received" && !t.loan_id) : true);

  const card = (label: string, value: any, tone: string) => (
    <div className="bg-white rounded-xl border border-[#D9E2DC] p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={"text-xl font-bold " + tone}>{value ?? "-"}</p>
    </div>
  );

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex justify-between items-start flex-wrap gap-3 mb-4">
          <div>
            <h2 className="text-2xl font-bold">I&amp;M Payments</h2>
            <p className="text-sm text-gray-500">Payments arrive from the bank's confirmation texts. Check each one against the I&amp;M app or statement and verify it, then match it to a loan.</p>
          </div>
          <button onClick={() => router.push("/matching")} className="px-4 py-2 bg-green-700 text-white rounded-lg text-sm">Go to Match Payments</button>
        </div>

        {msg && <div className={"mb-4 p-3 rounded-lg text-sm " + (msg.type === "ok" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700")}>{msg.text}</div>}
        {s && s.unparsed > 0 && (
          <div className="mb-4 p-3 rounded-lg text-sm bg-amber-100 text-amber-900">
            {s.unparsed} message(s) looked like deposits but could not be read. They are listed at the bottom. Send me one so I can update the reader.
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          {card("Awaiting verification", s?.unverified, "text-amber-700")}
          {card("Waiting to match", s?.unmatched, "text-blue-700")}
          {card("Unreadable messages", s?.unparsed, "text-red-600")}
          {card("Last text received", s?.last_sms_at ? when(s.last_sms_at) : "None yet", "text-gray-800")}
        </div>

        <div className="flex gap-2 mb-3">
          {([["all", "All"], ["unverified", "Unverified"], ["waiting", "Waiting to match"]] as [string, string][]).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={"px-4 py-1.5 rounded-lg text-sm " + (tab === k ? "bg-green-700 text-white" : "bg-white border")}>{l}</button>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-[#D9E2DC] overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-gray-50"><tr className="text-left text-gray-500 border-b">
              <th className="p-3">Paid</th><th className="p-3">Reference</th><th className="p-3">Payer (as the bank shows it)</th>
              <th className="p-3">Amount</th><th className="p-3">Verified</th><th className="p-3">Status</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {shown.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-gray-400">Nothing here</td></tr> :
                shown.map((t: any) => (
                  <tr key={t.id} className="border-b">
                    <td className="p-3 whitespace-nowrap">{when(t.txn_time || t.created_at)}</td>
                    <td className="p-3 font-mono text-xs">{t.reference}</td>
                    <td className="p-3">{t.payer}</td>
                    <td className="p-3 font-medium">{money(t.amount)}</td>
                    <td className="p-3">{t.verified
                      ? <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">Yes{t.verified_by_name ? " · " + t.verified_by_name : ""}</span>
                      : <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800">Not yet</span>}</td>
                    <td className="p-3">{state(t)}</td>
                    <td className="p-3">{!t.verified && <button onClick={() => verify(t)} className="px-3 py-1 bg-green-700 text-white rounded text-xs">Verify</button>}</td>
                  </tr>))}
            </tbody>
          </table>
        </div>

        {data.unparsed.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold mb-2">Messages that could not be read</h3>
            <div className="bg-white rounded-xl border border-[#D9E2DC] divide-y">
              {data.unparsed.map((u: any) => (
                <div key={u.id} className="p-3 text-sm"><p className="text-xs text-gray-500">{when(u.received_at)} · {u.sender || "unknown sender"} · {u.reason}</p><p className="font-mono text-xs mt-1 break-words">{u.raw_text}</p></div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}