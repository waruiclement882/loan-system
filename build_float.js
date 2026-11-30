const fs = require("fs");
const content = `"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "../components/Layout";

const API = "https://loan-system-h794.onrender.com";

export default function FloatPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({
    person_name: "", amount_given: "", amount_returned: "",
    notes: "", transaction_date: new Date().toISOString().split("T")[0],
  });

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  useEffect(() => {
    if (!token) { router.push("/login"); return; }
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch(API + "/api/float", { headers });
      const d = await res.json();
      setData(d);
    } catch { }
    setLoading(false);
  };

  const profit = form.amount_given && form.amount_returned
    ? parseFloat(form.amount_returned) - parseFloat(form.amount_given) : null;

  const handleSubmit = async () => {
    if (!form.person_name || !form.amount_given || !form.amount_returned) {
      setMsg({ type: "error", text: "Please fill in all required fields" }); return;
    }
    if (profit !== null && profit < 0) {
      setMsg({ type: "error", text: "Amount returned must be greater than amount given" }); return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(API + "/api/float", { method: "POST", headers, body: JSON.stringify(form) });
      const d = await res.json();
      if (d.error) { setMsg({ type: "error", text: d.error }); }
      else {
        setMsg({ type: "success", text: "Float transaction recorded!" });
        setForm({ person_name: "", amount_given: "", amount_returned: "", notes: "", transaction_date: new Date().toISOString().split("T")[0] });
        setShowForm(false); loadData();
      }
    } catch { setMsg({ type: "error", text: "Failed to record transaction" }); }
    setSubmitting(false);
    setTimeout(() => setMsg(null), 4000);
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this transaction?")) return;
    try { await fetch(API + "/api/float/" + id, { method: "DELETE", headers }); loadData(); } catch { }
  };

  const fmt = (n) => "KSh " + parseFloat(n || 0).toLocaleString();

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B2545]">Float Income</h1>
            <p className="text-xs text-gray-400 mt-0.5">Same-day lending and short-term float tracking</p>
          </div>
          <div className="flex gap-2">
            <button onClick={loadData} className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium">Refresh</button>
            <button onClick={() => setShowForm(!showForm)} className="bg-[#1565C0] hover:bg-[#0D47A1] text-white px-4 py-2 rounded-xl text-sm font-semibold">+ Record Float</button>
          </div>
        </div>

        {data && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {[
              { label:"Total Given Out", val:fmt(data.totalGivenOut), sub:"Lent to customers", color:"#1565C0", bg:"#EAF2FB", border:"#BFDBFE" },
              { label:"Total Returned", val:fmt(data.totalReturned), sub:"Repayments received", color:"#059669", bg:"#D1FAE5", border:"#A7F3D0" },
              { label:"Total Float Income", val:fmt(data.totalProfit), sub:"Net profit earned", color:"#7C3AED", bg:"#EDE9FE", border:"#C4B5FD" },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-2xl border p-4 shadow-sm" style={{ borderColor: k.border }}>
                <p className="text-xs text-gray-400">{k.label}</p>
                <p className="text-2xl font-bold mt-1" style={{ color: k.color }}>{k.val}</p>
                <p className="text-xs text-gray-400 mt-0.5">{k.sub}</p>
              </div>
            ))}
          </div>
        )}

        {msg && (
          <div className={"mb-5 px-4 py-3 rounded-xl text-sm border " + (msg.type === "success" ? "bg-green-50 text-green-800 border-green-200" : "bg-red-50 text-red-800 border-red-200")}>
            {msg.text}
          </div>
        )}

        {showForm && (
          <div className="bg-white rounded-2xl border border-[#BFDBFE] mb-6 overflow-hidden">
            <div className="bg-[#0B2545] px-5 py-3 flex items-center justify-between">
              <div>
                <p className="text-white font-semibold text-sm">Record Float Transaction</p>
                <p className="text-white/50 text-xs">Short-term lending ledger entry</p>
              </div>
              <button onClick={() => setShowForm(false)} className="text-white/60 hover:text-white text-xs">Close</button>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                {[
                  { label:"Person Name *", key:"person_name", type:"text", placeholder:"e.g. John Kamau" },
                  { label:"Amount Given (KSh) *", key:"amount_given", type:"number", placeholder:"e.g. 5000" },
                  { label:"Amount Returned (KSh) *", key:"amount_returned", type:"number", placeholder:"e.g. 5500" },
                  { label:"Transaction Date", key:"transaction_date", type:"date", placeholder:"" },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">{f.label}</label>
                    <input type={f.type} placeholder={f.placeholder} value={form[f.key]}
                      onChange={e => setForm({...form, [f.key]: e.target.value})}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                  </div>
                ))}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Notes</label>
                  <input placeholder="Optional notes" value={form.notes}
                    onChange={e => setForm({...form, notes: e.target.value})}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
              </div>
              {profit !== null && (
                <div className={"rounded-xl px-4 py-3 mb-4 " + (profit >= 0 ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200")}>
                  <p className={"text-sm font-bold " + (profit >= 0 ? "text-green-800" : "text-red-800")}>
                    Float Income: KSh {profit.toLocaleString()}
                  </p>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => setShowForm(false)} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-5 py-2 rounded-xl text-sm font-semibold">Cancel</button>
                <button onClick={handleSubmit} disabled={submitting} className="bg-[#1565C0] hover:bg-[#0D47A1] text-white px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50">
                  {submitting ? "Recording..." : "Record Transaction"}
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : data?.transactions?.length > 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="font-semibold text-[#0B2545] text-sm">Float Ledger</p>
              <p className="text-xs text-gray-400 mt-0.5">{data.transactions.length} transactions recorded</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {["Date","Person","Given Out","Returned","Float Income","Notes",""].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.transactions.map((t) => {
                    const p = parseFloat(t.profit || 0);
                    return (
                      <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{new Date(t.transaction_date).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</td>
                        <td className="px-4 py-3 font-medium text-gray-800">{t.person_name}</td>
                        <td className="px-4 py-3 font-medium text-gray-700">{fmt(t.amount_given)}</td>
                        <td className="px-4 py-3 font-medium text-[#059669]">{fmt(t.amount_returned)}</td>
                        <td className="px-4 py-3"><span className={"font-bold " + (p > 0 ? "text-[#7C3AED]" : "text-red-500")}>{p > 0 ? "+" : ""}{fmt(p)}</span></td>
                        <td className="px-4 py-3 text-xs text-gray-400">{t.notes || "-"}</td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleDelete(t.id)} className="text-xs text-red-500 border border-red-100 px-2 py-1 rounded-lg bg-red-50 font-medium">Delete</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-[#0B2545]">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-white font-bold text-xs">TOTAL</td>
                    <td className="px-4 py-3 text-blue-300 font-bold text-xs">{fmt(data.totalGivenOut)}</td>
                    <td className="px-4 py-3 text-green-300 font-bold text-xs">{fmt(data.totalReturned)}</td>
                    <td className="px-4 py-3 text-purple-300 font-bold text-xs">+{fmt(data.totalProfit)}</td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center">
            <p className="text-gray-500 font-medium">No float transactions yet</p>
            <p className="text-gray-400 text-sm mt-1">Record a float transaction using the button above</p>
          </div>
        )}
      </div>
    </Layout>
  );
}`;
fs.writeFileSync("loan-frontend/app/float/page.tsx", content, "utf8");
console.log("Float written:", content.length);
process.exit(0);
