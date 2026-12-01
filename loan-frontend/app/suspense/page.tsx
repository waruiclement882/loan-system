"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "../components/Layout";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";

export default function SuspensePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("pending");
  const [pending, setPending] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [applyForm, setApplyForm] = useState({ customer_id: "", amount: "", use_case: "installment", loan_id: "", notes: "" });
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  useEffect(() => {
    if (!token) { router.push("/login"); return; }
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pendingRes, balancesRes] = await Promise.all([
        fetch(API + "/api/suspense/pending", { headers }),
        fetch(API + "/api/suspense/balances", { headers })
      ]);
      const pendingData = await pendingRes.json();
      const balancesData = await balancesRes.json();
      setPending(Array.isArray(pendingData) ? pendingData : []);
      setBalances(Array.isArray(balancesData) ? balancesData : []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const approveOverpayment = async (id: number) => {
    if (!confirm("Approve this overpayment and move to suspense balance?")) return;
    try {
      const res = await fetch(API + "/api/suspense/pending/" + id + "/approve", { method: "POST", headers });
      const data = await res.json();
      if (data.error) alert(data.error);
      else loadData();
    } catch { alert("Failed to approve"); }
  };

  const loadHistory = async (customerId: number, customerName: string) => {
    try {
      const res = await fetch(API + "/api/suspense/history/" + customerId, { headers });
      const data = await res.json();
      setHistory(Array.isArray(data) ? data : []);
      setSelectedCustomer(customerName);
      setShowHistory(true);
    } catch { alert("Failed to load history"); }
  };

  const handleApply = async () => {
    if (!applyForm.customer_id || !applyForm.amount || !applyForm.use_case) {
      alert("Customer, amount and use case are required"); return;
    }
    setApplying(true);
    try {
      const res = await fetch(API + "/api/suspense/apply", { method: "POST", headers, body: JSON.stringify(applyForm) });
      const data = await res.json();
      if (data.error) alert(data.error);
      else {
        setShowApplyForm(false);
        setApplyForm({ customer_id: "", amount: "", use_case: "installment", loan_id: "", notes: "" });
        loadData();
      }
    } catch { alert("Failed to apply suspense"); }
    setApplying(false);
  };

  const totalSuspense = balances.reduce((s: number, b: any) => s + parseFloat(b.suspense_balance || 0), 0);
  const fmt = (n: any) => "KSh " + parseFloat(n || 0).toLocaleString();

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B2545]">Suspense Account</h1>
            <p className="text-xs text-gray-400 mt-0.5">Temporary clearing ledger for unidentified and overpaid amounts</p>
          </div>
          <div className="flex gap-2">
            <button onClick={loadData} className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium">Refresh</button>
            {balances.length > 0 && (
              <button onClick={() => setShowApplyForm(true)} className="bg-[#059669] hover:bg-[#047857] text-white px-4 py-2 rounded-xl text-sm font-semibold">+ Apply Suspense</button>
            )}
          </div>
        </div>

        {pending.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <div>
              <p className="text-sm font-bold text-amber-800">{pending.length} overpayment{pending.length > 1 ? "s" : ""} awaiting review</p>
              <p className="text-xs text-amber-600">These must be cleared before month-end close</p>
            </div>
            <button onClick={() => setActiveTab("pending")} className="ml-auto text-xs font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg">Review Now</button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {[
            { label:"Pending Overpayments", val:pending.length, sub:"Awaiting admin review", color:"#D97706", bg:"#FEF3C7", border:"#FDE68A" },
            { label:"Customers with Balance", val:balances.length, sub:"Have suspense funds", color:"#1565C0", bg:"#EAF2FB", border:"#BFDBFE" },
            { label:"Total Suspense Funds", val:fmt(totalSuspense), sub:"Across all customers", color:"#059669", bg:"#D1FAE5", border:"#A7F3D0" },
          ].map(k => (
            <div key={k.label} className="bg-white rounded-2xl border p-4 shadow-sm" style={{ borderColor: k.border }}>
              <p className="text-xs text-gray-400">{k.label}</p>
              <p className="text-2xl font-bold mt-1" style={{ color: k.color }}>{k.val}</p>
              <p className="text-xs text-gray-400 mt-0.5">{k.sub}</p>
            </div>
          ))}
        </div>

        {showApplyForm && (
          <div className="bg-white rounded-2xl border border-[#BFDBFE] mb-6 overflow-hidden">
            <div className="bg-[#0B2545] px-5 py-3 flex items-center justify-between">
              <div>
                <p className="text-white font-semibold text-sm">Apply Suspense Balance</p>
                <p className="text-white/50 text-xs">Transfer suspense funds to a loan or account</p>
              </div>
              <button onClick={() => setShowApplyForm(false)} className="text-white/60 hover:text-white text-xs">Close</button>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Customer</label>
                  <select value={applyForm.customer_id} onChange={e => setApplyForm({...applyForm, customer_id: e.target.value})}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                    <option value="">Select customer...</option>
                    {balances.map(b => <option key={b.customer_id} value={b.customer_id}>{b.customer_name} - Balance: {fmt(b.suspense_balance)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Amount (KSh)</label>
                  <input type="number" value={applyForm.amount} onChange={e => setApplyForm({...applyForm, amount: e.target.value})}
                    placeholder="Amount to apply" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Use Case</label>
                  <select value={applyForm.use_case} onChange={e => setApplyForm({...applyForm, use_case: e.target.value})}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                    <option value="installment">Apply to Loan Installment</option>
                    <option value="full_repayment">Full Loan Repayment</option>
                    <option value="refund">Refund to Customer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Loan ID (if applicable)</label>
                  <input type="text" value={applyForm.loan_id} onChange={e => setApplyForm({...applyForm, loan_id: e.target.value})}
                    placeholder="e.g. 114" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Notes</label>
                  <input type="text" value={applyForm.notes} onChange={e => setApplyForm({...applyForm, notes: e.target.value})}
                    placeholder="Reason for applying suspense balance" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setShowApplyForm(false)} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-5 py-2 rounded-xl text-sm font-semibold">Cancel</button>
                <button onClick={handleApply} disabled={applying} className="bg-[#059669] hover:bg-[#047857] text-white px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50">
                  {applying ? "Applying..." : "Apply Suspense"}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2 mb-5 flex-wrap">
          {[
            { key:"pending", label:"Pending Overpayments", count:pending.length },
            { key:"balances", label:"Suspense Balances", count:balances.length },
          ].map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={"px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 " + (activeTab === tab.key ? "bg-[#0B2545] text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50")}>
              {tab.label}
              {tab.count > 0 && <span className={"text-xs px-2 py-0.5 rounded-full font-bold " + (activeTab === tab.key ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700")}>{tab.count}</span>}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {activeTab === "pending" && (
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <p className="font-semibold text-[#0B2545] text-sm">Overpayments Awaiting Review</p>
                  <p className="text-xs text-gray-400 mt-0.5">Payments that exceeded the loan balance</p>
                </div>
                {pending.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                    </div>
                    <p className="text-gray-500 font-medium text-sm">No pending overpayments</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100">
                        <tr>{["#","Customer","Loan","Overpaid Amount","Transaction","Date","Action"].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}</tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {pending.map((p: any) => (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-xs font-mono text-gray-400">#{p.id}</td>
                            <td className="px-4 py-3 font-medium text-gray-800">{p.customer_name || "Unknown"}</td>
                            <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{p.loan_id}</td>
                            <td className="px-4 py-3 font-bold text-amber-600">{fmt(p.amount)}</td>
                            <td className="px-4 py-3 text-xs font-mono text-gray-500">{p.transaction_code || "-"}</td>
                            <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">{p.payment_date ? new Date(p.payment_date).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}) : "-"}</td>
                            <td className="px-4 py-3">
                              <button onClick={() => approveOverpayment(p.id)} className="bg-[#059669] hover:bg-[#047857] text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Approve</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === "balances" && (
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#0B2545] text-sm">Customer Suspense Balances</p>
                    <p className="text-xs text-gray-400 mt-0.5">Approved funds held in suspense - ready to apply</p>
                  </div>
                  <p className="text-sm font-bold text-[#059669]">Total: {fmt(totalSuspense)}</p>
                </div>
                {balances.length === 0 ? (
                  <div className="text-center py-16 text-gray-400 text-sm">No suspense balances</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100">
                        <tr>{["Customer","Phone","Suspense Balance","Last Updated","Actions"].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}</tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {balances.map((b: any) => (
                          <tr key={b.customer_id} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-[#EAF2FB] text-[#1565C0] flex items-center justify-center font-bold text-xs">{b.customer_name?.charAt(0)?.toUpperCase()}</div>
                                <span className="font-medium text-gray-800">{b.customer_name}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-500">{b.phone || "-"}</td>
                            <td className="px-4 py-3 font-bold text-[#059669] text-base">{fmt(b.suspense_balance)}</td>
                            <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">{b.last_updated ? new Date(b.last_updated).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}) : "-"}</td>
                            <td className="px-4 py-3">
                              <div className="flex gap-2">
                                <button onClick={() => { setApplyForm({...applyForm, customer_id: b.customer_id}); setShowApplyForm(true); }}
                                  className="bg-[#059669] hover:bg-[#047857] text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Apply</button>
                                <button onClick={() => loadHistory(b.customer_id, b.customer_name)}
                                  className="bg-[#EAF2FB] hover:bg-[#BFDBFE] text-[#1565C0] px-3 py-1.5 rounded-lg text-xs font-semibold">History</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0B2545]">
                        <tr>
                          <td colSpan={2} className="px-4 py-3 text-white font-bold text-xs">TOTAL SUSPENSE</td>
                          <td className="px-4 py-3 text-green-300 font-bold text-xs">{fmt(totalSuspense)}</td>
                          <td colSpan={2}></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {showHistory && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden">
              <div className="bg-[#0B2545] px-5 py-4 flex items-center justify-between">
                <div>
                  <p className="text-white font-bold">Suspense History</p>
                  <p className="text-white/50 text-xs">{selectedCustomer}</p>
                </div>
                <button onClick={() => setShowHistory(false)} className="text-white/60 hover:text-white text-sm">Close</button>
              </div>
              <div className="overflow-y-auto max-h-[60vh]">
                {history.length === 0 ? (
                  <div className="text-center py-12 text-gray-400 text-sm">No history found</div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100 sticky top-0">
                      <tr>{["Date","Type","Amount","Notes"].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {history.map((h: any) => (
                        <tr key={h.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-xs text-gray-400">{new Date(h.created_at).toLocaleDateString("en-KE")}</td>
                          <td className="px-4 py-3"><span className={"text-xs px-2 py-1 rounded-full font-semibold " + (h.type === "credit" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700")}>{h.type}</span></td>
                          <td className="px-4 py-3 font-bold text-gray-800">{fmt(h.amount)}</td>
                          <td className="px-4 py-3 text-xs text-gray-500">{h.notes || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}