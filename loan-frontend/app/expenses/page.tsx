"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "../components/Layout";

const API = "https://loan-system-h794.onrender.com";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const ACCOUNT_CODES: Record<string,string> = {
  "Salaries": "5100", "Rent": "5200", "Transport": "5300", "Utilities": "5400",
  "Bank Charges": "5500", "Stationery": "5600", "Marketing": "5700",
  "Airtime": "5800", "Bad Debt": "5900", "Other": "5999",
};

const CATEGORY_COLORS: Record<string,{bg:string,text:string,border:string}> = {
  "Salaries":    { bg:"#EAF2FB", text:"#1565C0", border:"#BFDBFE" },
  "Rent":        { bg:"#F3E8FF", text:"#7C3AED", border:"#DDD6FE" },
  "Transport":   { bg:"#FEF3C7", text:"#D97706", border:"#FDE68A" },
  "Utilities":   { bg:"#FEE2E2", text:"#DC2626", border:"#FECACA" },
  "Bank Charges":{ bg:"#F1F5F9", text:"#475569", border:"#E2E8F0" },
  "Stationery":  { bg:"#D1FAE5", text:"#059669", border:"#A7F3D0" },
  "Marketing":   { bg:"#FCE7F3", text:"#9D174D", border:"#FBCFE8" },
  "Airtime":     { bg:"#ECFDF5", text:"#065F46", border:"#A7F3D0" },
  "Bad Debt":    { bg:"#FFF7ED", text:"#C2410C", border:"#FED7AA" },
};

export default function ExpensesPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("expenses");
  const [pnlTab, setPnlTab] = useState("summary");
  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [pnl, setPnl] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [filterMonth, setFilterMonth] = useState(new Date().getMonth() + 1);
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());
  const [filterCategory, setFilterCategory] = useState("");
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [writtenOff, setWrittenOff] = useState<any>({ loans: [], totalWrittenOff: 0, totalRecovered: 0 });
  const [recoveryForm, setRecoveryForm] = useState({ loan_id: "", amount: "", transaction_code: "", notes: "" });
  const [showRecoveryForm, setShowRecoveryForm] = useState<number | null>(null);
  const [submittingRecovery, setSubmittingRecovery] = useState(false);

  const [form, setForm] = useState({
    category: "", description: "", amount: "",
    payment_method: "cash", reference: "",
    expense_date: new Date().toISOString().split("T")[0],
  });

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };
  const years = Array.from({ length: 3 }, (_, i) => new Date().getFullYear() - 1 + i);

  useEffect(() => {
    if (!token) { router.push("/login"); return; }
    loadCategories(); loadExpenses(); loadPnl(); loadWrittenOff();
  }, []);

  useEffect(() => { loadExpenses(); }, [filterMonth, filterYear, filterCategory]);
  useEffect(() => { loadPnl(); }, [filterMonth, filterYear]);

  const loadCategories = async () => {
    try {
      const res = await fetch(`${API}/api/expenses/categories`, { headers });
      const data = await res.json();
      setCategories(data.map((c: any) => c.name));
    } catch { }
  };

  const loadExpenses = async () => {
    setLoading(true);
    try {
      let url = `${API}/api/expenses?month=${filterMonth}&year=${filterYear}`;
      if (filterCategory) url += `&category=${encodeURIComponent(filterCategory)}`;
      const res = await fetch(url, { headers });
      const data = await res.json();
      setExpenses(data.expenses || []);
      setTotalExpenses(data.total || 0);
    } catch { }
    setLoading(false);
  };

  const loadPnl = async () => {
    try {
      const res = await fetch(`${API}/api/expenses/pnl?month=${filterMonth}&year=${filterYear}`, { headers });
      const data = await res.json();
      setPnl(data);
    } catch { }
  };

  const loadWrittenOff = async () => {
    try {
      const res = await fetch(`${API}/api/expenses/written-off`, { headers });
      const data = await res.json();
      setWrittenOff(data || { loans: [], totalWrittenOff: 0, totalRecovered: 0 });
    } catch {}
  };

  const handleBadDebtRecovery = async (loanId: number) => {
    if (!recoveryForm.amount) { setMsg({ type: "error", text: "Amount is required" }); return; }
    setSubmittingRecovery(true);
    try {
      const res = await fetch(`${API}/api/expenses/bad-debt-recovery`, {
        method: "POST", headers,
        body: JSON.stringify({ loan_id: loanId, amount: recoveryForm.amount, transaction_code: recoveryForm.transaction_code, notes: recoveryForm.notes })
      });
      const data = await res.json();
      if (data.error) setMsg({ type: "error", text: data.error });
      else {
        setMsg({ type: "success", text: data.message });
        setShowRecoveryForm(null);
        setRecoveryForm({ loan_id: "", amount: "", transaction_code: "", notes: "" });
        loadWrittenOff();
      }
    } catch { setMsg({ type: "error", text: "Failed to record recovery" }); }
    setSubmittingRecovery(false);
  };

  const handleSubmit = async () => {
    if (!form.category || !form.description || !form.amount) {
      setMsg({ type: "error", text: "Please fill in all required fields" }); return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/api/expenses`, { method: "POST", headers, body: JSON.stringify(form) });
      const data = await res.json();
      if (data.error) { setMsg({ type: "error", text: data.error }); }
      else {
        setMsg({ type: "success", text: "Expense recorded!" });
        setForm({ category: "", description: "", amount: "", payment_method: "cash", reference: "", expense_date: new Date().toISOString().split("T")[0] });
        setShowForm(false); loadExpenses(); loadPnl();
      }
    } catch { setMsg({ type: "error", text: "Failed to record expense" }); }
    setSubmitting(false);
    setTimeout(() => setMsg(null), 4000);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this expense?")) return;
    await fetch(`${API}/api/expenses/${id}`, { method: "DELETE", headers });
    loadExpenses(); loadPnl();
  };

  const getCategoryColor = (cat: string) => {
    return CATEGORY_COLORS[cat] || { bg:"#F1F5F9", text:"#475569", border:"#E2E8F0" };
  };

  const fmt = (n: any) => parseFloat(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtSimple = (n: any) => "KSh " + parseFloat(n || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  const categoryBreakdown = expenses.reduce((acc: any, exp: any) => {
    if (!acc[exp.category]) acc[exp.category] = 0;
    acc[exp.category] += parseFloat(exp.amount || 0);
    return acc;
  }, {});
    return (
    <Layout>
      <div className="p-4 md:p-6 max-w-7xl mx-auto">

        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B2545]">Expenses & P&L</h1>
            <p className="text-xs text-gray-400 mt-0.5">{MONTHS[filterMonth-1]} {filterYear} &mdash; Payment Voucher & Profit/Loss Module</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => window.print()}
              className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              Print
            </button>
            <button onClick={() => setShowForm(!showForm)}
              className="bg-[#1565C0] hover:bg-[#0D47A1] text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
              + Record Expense
            </button>
          </div>
        </div>

        {/* Period Filter */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-5 flex items-center gap-3 flex-wrap">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Period</span>
          <select value={filterMonth} onChange={e => setFilterMonth(parseInt(e.target.value))}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
            {MONTHS.map((m,i) => <option key={i+1} value={i+1}>{m}</option>)}
          </select>
          <select value={filterYear} onChange={e => setFilterYear(parseInt(e.target.value))}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <span className="text-sm font-semibold text-[#0B2545]">{MONTHS[filterMonth-1]} {filterYear}</span>
          <div className="ml-auto flex gap-3 flex-wrap">
            {[
              { label:"Total Expenses", val:fmtSimple(totalExpenses), color:"#DC2626", bg:"#FEE2E2" },
              { label:"Records", val:String(expenses.length), color:"#1565C0", bg:"#EAF2FB" },
              { label:"Net Profit", val: pnl ? (pnl.net_profit >= 0 ? "+" : "-") + fmtSimple(Math.abs(pnl.net_profit)) : "—", color: pnl && pnl.net_profit >= 0 ? "#059669" : "#DC2626", bg: pnl && pnl.net_profit >= 0 ? "#D1FAE5" : "#FEE2E2" },
            ].map(k => (
              <div key={k.label} className="rounded-xl px-3 py-2 flex flex-col items-end" style={{ backgroundColor: k.bg }}>
                <p className="text-[10px] text-gray-500 font-medium">{k.label}</p>
                <p className="text-sm font-bold" style={{ color: k.color }}>{k.val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Alert */}
        {msg && (
          <div className={`mb-5 px-4 py-3 rounded-xl text-sm border flex items-center gap-2 ${msg.type === "success" ? "bg-green-50 text-green-800 border-green-200" : "bg-red-50 text-red-800 border-red-200"}`}>
            {msg.text}
          </div>
        )}

        {/* Payment Voucher Form */}
        {showForm && (
          <div className="bg-white rounded-2xl border border-[#BFDBFE] mb-6 overflow-hidden">
            <div className="bg-[#0B2545] px-5 py-3 flex items-center justify-between">
              <div>
                <p className="text-white font-semibold text-sm">Payment Voucher</p>
                <p className="text-white/50 text-xs">Record an operating expense</p>
              </div>
              <button onClick={() => setShowForm(false)} className="text-white/60 hover:text-white text-xs">Close</button>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5 pb-5 border-b border-gray-100">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Date</label>
                  <input type="date" value={form.expense_date} onChange={e => setForm({...form, expense_date: e.target.value})}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Payment Mode</label>
                  <select value={form.payment_method} onChange={e => setForm({...form, payment_method: e.target.value})}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                    <option value="cash">Cash</option>
                    <option value="mpesa">M-Pesa</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Reference No.</label>
                  <input type="text" value={form.reference} onChange={e => setForm({...form, reference: e.target.value})}
                    placeholder="e.g. CHQ-001"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Account Code</label>
                  <div className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50 text-gray-500">
                    {form.category ? (ACCOUNT_CODES[form.category] || "5999") : "—"}
                  </div>
                </div>
              </div>

              {/* Dr/Cr Journal Entry Table */}
              <div className="border border-gray-200 rounded-xl overflow-hidden mb-5">
                <div className="grid grid-cols-12 bg-[#0B2545] text-white text-xs font-semibold uppercase tracking-wide">
                  <div className="col-span-1 px-3 py-2">A/C</div>
                  <div className="col-span-4 px-3 py-2">Account Head</div>
                  <div className="col-span-4 px-3 py-2">Narration</div>
                  <div className="col-span-2 px-3 py-2 text-right">Amount (KSh)</div>
                  <div className="col-span-1 px-3 py-2 text-center">Dr/Cr</div>
                </div>
                <div className="grid grid-cols-12 border-t border-gray-100 items-center">
                  <div className="col-span-1 px-3 py-3 text-xs text-gray-400 font-mono">
                    {form.category ? (ACCOUNT_CODES[form.category] || "5999") : "—"}
                  </div>
                  <div className="col-span-4 px-3 py-3">
                    <select value={form.category} onChange={e => setForm({...form, category: e.target.value})}
                      className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                      <option value="">Select account head...</option>
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="col-span-4 px-3 py-3">
                    <input value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                      placeholder="Narration e.g. June salary for loan officer"
                      className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                  </div>
                  <div className="col-span-2 px-3 py-3">
                    <input type="number" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})}
                      placeholder="0.00"
                      className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                  </div>
                  <div className="col-span-1 px-3 py-3 text-center">
                    <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">Dr</span>
                  </div>
                </div>
                <div className="grid grid-cols-12 border-t border-gray-100 bg-gray-50 items-center">
                  <div className="col-span-1 px-3 py-2 text-xs text-gray-400 font-mono">1000</div>
                  <div className="col-span-4 px-3 py-2 text-sm text-gray-500 font-medium">
                    {form.payment_method === "cash" ? "Cash Account" : form.payment_method === "mpesa" ? "M-Pesa / KCB Float" : form.payment_method === "bank" ? "Bank Account" : "Cheque Account"}
                  </div>
                  <div className="col-span-4 px-3 py-2 text-xs text-gray-400">
                    {form.category ? `Being ${form.category.toLowerCase()} expense paid` : "Being expense paid"}
                  </div>
                  <div className="col-span-2 px-3 py-2 text-right text-sm font-medium text-gray-600">
                    {form.amount ? parseFloat(form.amount).toLocaleString(undefined,{minimumFractionDigits:2}) : "—"}
                  </div>
                  <div className="col-span-1 px-3 py-2 text-center">
                    <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded">Cr</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="bg-gray-50 rounded-xl px-4 py-2 flex items-center gap-4">
                  <div className="text-xs text-gray-500">
                    <span className="font-semibold">Debit: </span>
                    <span className="text-red-600 font-bold">KSh {form.amount ? parseFloat(form.amount).toLocaleString() : "0"}</span>
                  </div>
                  <div className="w-px h-4 bg-gray-300" />
                  <div className="text-xs text-gray-500">
                    <span className="font-semibold">Credit: </span>
                    <span className="text-green-600 font-bold">KSh {form.amount ? parseFloat(form.amount).toLocaleString() : "0"}</span>
                  </div>
                  <div className="w-px h-4 bg-gray-300" />
                  <span className="text-xs font-bold text-[#059669]">Balanced</span>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setShowForm(false)}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-5 py-2 rounded-xl text-sm font-semibold transition-colors">
                    Cancel
                  </button>
                  <button onClick={handleSubmit} disabled={submitting}
                    className="bg-[#1565C0] hover:bg-[#0D47A1] text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50">
                    {submitting ? "Posting..." : "Post Voucher"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Tabs */}
        <div className="flex gap-2 mb-5 flex-wrap">
          {[{ key:"expenses", label:"Expenses Ledger" },{ key:"pnl", label:"P&L Report" }].map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`px-5 py-2 rounded-xl text-sm font-semibold transition-colors ${activeTab === tab.key ? "bg-[#0B2545] text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"}`}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* EXPENSES LEDGER TAB */}
        {activeTab === "expenses" && (
          <div className="space-y-4">
            {Object.keys(categoryBreakdown).length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {Object.entries(categoryBreakdown).map(([cat, amt]: any) => {
                  const col = getCategoryColor(cat);
                  const pct = totalExpenses > 0 ? ((amt / totalExpenses) * 100).toFixed(0) : 0;
                  return (
                    <button key={cat} onClick={() => setFilterCategory(cat === filterCategory ? "" : cat)}
                      className={`rounded-2xl p-3 text-left border-2 transition-all ${filterCategory === cat ? "shadow-md scale-105" : "hover:shadow-sm"}`}
                      style={{ backgroundColor: col.bg, borderColor: filterCategory === cat ? col.text : col.border }}>
                      <p className="text-xs font-mono text-gray-400">{ACCOUNT_CODES[cat] || "5999"}</p>
                      <p className="text-xs font-semibold mt-1 truncate" style={{ color: col.text }}>{cat}</p>
                      <p className="text-sm font-bold mt-1" style={{ color: col.text }}>KSh {Math.round(amt).toLocaleString()}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">{pct}% of total</p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
                <div>
                  <p className="font-semibold text-[#0B2545] text-sm">Expenses Ledger</p>
                  <p className="text-xs text-gray-400">{MONTHS[filterMonth-1]} {filterYear} &mdash; {expenses.length} entries</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button onClick={() => setFilterCategory("")}
                    className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${!filterCategory ? "bg-[#0B2545] text-white border-[#0B2545]" : "text-gray-500 border-gray-200 hover:border-[#0B2545]"}`}>
                    All
                  </button>
                  {categories.map(c => (
                    <button key={c} onClick={() => setFilterCategory(c === filterCategory ? "" : c)}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${filterCategory === c ? "bg-[#0B2545] text-white border-[#0B2545]" : "text-gray-500 border-gray-200 hover:border-[#0B2545]"}`}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-8 h-8 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : expenses.length === 0 ? (
                <div className="text-center py-16">
                  <p className="text-gray-500 font-medium text-sm">No expenses for this period</p>
                  <p className="text-gray-400 text-xs mt-1">Record an expense using the button above</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["A/C Code","Date","Category","Narration","Mode","Ref","Amount (Dr)","Status",""].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {expenses.map((exp: any) => {
                        const col = getCategoryColor(exp.category);
                        const status = exp.status || "approved";
                        return (
                          <tr key={exp.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 text-xs font-mono text-gray-400">{ACCOUNT_CODES[exp.category] || "5999"}</td>
                            <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                              {new Date(exp.expense_date).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-xs px-2 py-1 rounded-lg font-semibold"
                                style={{ backgroundColor: col.bg, color: col.text }}>{exp.category}</span>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-sm text-gray-800 truncate max-w-[200px]">{exp.description}</p>
                              {status === "rejected" && exp.rejection_reason && (
                                <p className="text-xs text-red-500 mt-0.5">Rejected: {exp.rejection_reason}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500 capitalize whitespace-nowrap">{exp.payment_method}</td>
                            <td className="px-4 py-3 text-xs font-mono text-gray-400">{exp.reference || "—"}</td>
                            <td className="px-4 py-3 font-bold text-red-600 whitespace-nowrap">KSh {fmt(exp.amount)}</td>
                            <td className="px-4 py-3">
                              <span className={`text-xs px-2 py-1 rounded-lg font-semibold ${
                                status === "approved" ? "bg-green-100 text-green-700" :
                                status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                                {status.charAt(0).toUpperCase() + status.slice(1)}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1.5">
                                {status === "approved" && (
                                  <button onClick={() => router.push("/voucher?id=" + exp.id)}
                                    className="text-xs text-[#1565C0] border border-[#BFDBFE] px-2 py-1 rounded-lg bg-[#EAF2FB] font-medium">
                                    Voucher
                                  </button>
                                )}
                                <button onClick={() => handleDelete(exp.id)}
                                  className="text-xs text-red-500 border border-red-100 px-2 py-1 rounded-lg bg-red-50 font-medium">
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#0B2545]">
                      <tr>
                        <td colSpan={6} className="px-4 py-3 font-bold text-white text-xs">TOTAL — {MONTHS[filterMonth-1]} {filterYear}</td>
                        <td className="px-4 py-3 font-bold text-red-300 text-sm">KSh {fmt(totalExpenses)}</td>
                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
                {/* P&L TAB */}
        {activeTab === "pnl" && pnl && (
          <div className="space-y-5">
            <div className="bg-[#0B2545] rounded-2xl p-5 text-white">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <p className="text-xs text-white/50 uppercase tracking-wide font-medium">Profit & Loss Account</p>
                  <p className="text-xl font-bold mt-0.5">Lunar Lumina Solutions</p>
                  <p className="text-white/60 text-sm">For the period: {MONTHS[pnl.month-1]} {pnl.year}</p>
                </div>
                <div className={`rounded-xl px-6 py-4 ${pnl.net_profit >= 0 ? "bg-green-500/20 border border-green-500/30" : "bg-red-500/20 border border-red-500/30"}`}>
                  <p className="text-xs text-white/60 uppercase tracking-wide">Net {pnl.net_profit >= 0 ? "Profit" : "Loss"}</p>
                  <p className={`text-3xl font-black mt-0.5 ${pnl.net_profit >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {pnl.net_profit >= 0 ? "+" : "-"}KSh {fmt(Math.abs(pnl.net_profit))}
                  </p>
                  <p className="text-white/40 text-xs mt-0.5">{pnl.profit_margin}% margin</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-5">
                {[
                  { label:"Total Income", val:"KSh " + fmt(pnl.income.total), color:"#34D399" },
                  { label:"Total Expenses", val:"KSh " + fmt(pnl.expenses.total), color:"#F87171" },
                  { label:"Loans Disbursed", val:"KSh " + fmt(pnl.disbursed.total), color:"#60A5FA" },
                ].map(k => (
                  <div key={k.label} className="bg-white/10 rounded-xl p-3">
                    <p className="text-xs text-white/50">{k.label}</p>
                    <p className="text-base font-bold mt-0.5" style={{ color: k.color }}>{k.val}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              {[
                { key:"summary", label:"P&L Summary" },
                { key:"all_loans", label:"All Loans with Payments" },
                { key:"new_loans", label:"New Loans This Month" },
                { key:"bad_debt", label:"Bad Debt" },
              ].map(t => (
                <button key={t.key} onClick={() => setPnlTab(t.key)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${pnlTab === t.key ? "bg-[#1565C0] text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {pnlTab === "summary" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="bg-[#059669] px-5 py-3">
                    <p className="text-white font-bold text-sm">INCOME ACCOUNT</p>
                    <p className="text-green-200 text-xs">Revenue for {MONTHS[pnl.month-1]} {pnl.year}</p>
                  </div>
                  <div className="divide-y divide-gray-50">
                    <div className="px-5 py-3 flex justify-between items-center bg-gray-50">
                      <div>
                        <p className="text-xs font-mono text-gray-400">4100</p>
                        <p className="text-sm font-semibold text-gray-700">Loan Repayments (Total)</p>
                        <p className="text-xs text-gray-400">{pnl.income.repayments.count} payments received</p>
                      </div>
                      <p className="font-bold text-gray-600">KSh {fmt(pnl.income.repayments.total)}</p>
                    </div>
                    <div className="px-5 py-3 pl-10 flex justify-between items-center">
                      <div>
                        <p className="text-xs font-mono text-gray-400">4110</p>
                        <p className="text-sm text-gray-600">Interest Income</p>
                        <p className="text-xs text-gray-400">Actual profit portion</p>
                      </div>
                      <p className="font-bold text-[#059669]">KSh {fmt(pnl.income.repayments.interest)}</p>
                    </div>
                    <div className="px-5 py-3 pl-10 flex justify-between items-center">
                      <div>
                        <p className="text-xs font-mono text-gray-400">4120</p>
                        <p className="text-sm text-gray-600">Principal Recovered</p>
                        <p className="text-xs text-gray-400">Capital returned (not income)</p>
                      </div>
                      <p className="font-medium text-gray-400">KSh {fmt(pnl.income.repayments.principal)}</p>
                    </div>
                    <div className="px-5 py-3 flex justify-between items-center">
                      <div>
                        <p className="text-xs font-mono text-gray-400">4200</p>
                        <p className="text-sm font-semibold text-gray-700">Processing Fees</p>
                        <p className="text-xs text-gray-400">{pnl.income.processing_fees.count} loans</p>
                      </div>
                      <p className="font-bold text-[#059669]">KSh {fmt(pnl.income.processing_fees.total)}</p>
                    </div>
                    <div className="px-5 py-3 flex justify-between items-center">
                      <div>
                        <p className="text-xs font-mono text-gray-400">4300</p>
                        <p className="text-sm font-semibold text-gray-700">Float Income</p>
                        <p className="text-xs text-gray-400">{pnl.income.float_income.count} transactions</p>
                      </div>
                      <p className="font-bold text-[#059669]">KSh {fmt(pnl.income.float_income.total)}</p>
                    </div>
                    {pnl.bad_debt_recovery?.total > 0 && (
                      <div className="px-5 py-3 flex justify-between items-center">
                        <div>
                          <p className="text-xs font-mono text-gray-400">4400</p>
                          <p className="text-sm font-semibold text-gray-700">Bad Debt Recovery</p>
                        </div>
                        <p className="font-bold text-[#059669]">KSh {fmt(pnl.bad_debt_recovery.total)}</p>
                      </div>
                    )}
                    <div className="px-5 py-3 flex justify-between items-center bg-green-50">
                      <p className="font-bold text-gray-800">TOTAL INCOME</p>
                      <p className="font-black text-[#059669] text-lg">KSh {fmt(pnl.income.total)}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="bg-[#DC2626] px-5 py-3">
                    <p className="text-white font-bold text-sm">EXPENSES ACCOUNT</p>
                    <p className="text-red-200 text-xs">Operating costs for {MONTHS[pnl.month-1]} {pnl.year}</p>
                  </div>
                  {pnl.expenses.breakdown.length === 0 ? (
                    <div className="text-center py-12 text-gray-400 text-sm">No expenses recorded</div>
                  ) : (
                    <div className="divide-y divide-gray-50">
                      {pnl.expenses.breakdown.map((exp: any, idx: number) => {
                        const col = getCategoryColor(exp.category);
                        const pct = pnl.expenses.total > 0 ? ((parseFloat(exp.total) / pnl.expenses.total) * 100).toFixed(1) : 0;
                        return (
                          <div key={exp.category} className="px-5 py-3 flex justify-between items-center">
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-mono text-gray-400">{ACCOUNT_CODES[exp.category] || (5100 + idx * 100)}</p>
                                <span className="text-xs px-1.5 py-0.5 rounded font-semibold"
                                  style={{ backgroundColor: col.bg, color: col.text }}>{exp.category}</span>
                              </div>
                              <p className="text-xs text-gray-400 mt-0.5">{exp.count} record{exp.count > 1 ? "s" : ""} &mdash; {pct}% of expenses</p>
                              <div className="mt-1 h-1 bg-gray-100 rounded-full overflow-hidden w-32">
                                <div className="h-full bg-red-400 rounded-full" style={{ width: pct + "%" }} />
                              </div>
                            </div>
                            <p className="font-bold text-red-600 whitespace-nowrap">KSh {fmt(exp.total)}</p>
                          </div>
                        );
                      })}
                      {pnl.bad_debt?.total > 0 && (
                        <div className="px-5 py-3 flex justify-between items-center">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-mono text-gray-400">5900</p>
                              <span className="text-xs px-1.5 py-0.5 rounded font-semibold bg-orange-100 text-orange-700">Bad Debt</span>
                            </div>
                            <p className="text-xs text-gray-400">{pnl.bad_debt.count} loan(s) written off</p>
                          </div>
                          <p className="font-bold text-orange-600">KSh {fmt(pnl.bad_debt.total)}</p>
                        </div>
                      )}
                      <div className="px-5 py-3 flex justify-between items-center bg-red-50">
                        <p className="font-bold text-gray-800">TOTAL EXPENSES</p>
                        <p className="font-black text-red-600 text-lg">KSh {fmt(pnl.expenses.total)}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 bg-white rounded-2xl border border-gray-100 p-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">Net {pnl.net_profit >= 0 ? "Profit" : "Loss"} — {MONTHS[pnl.month-1]} {pnl.year}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Interest KSh {fmt(pnl.income.repayments.interest)} + Fees KSh {fmt(pnl.income.processing_fees.total)} + Float KSh {fmt(pnl.income.float_income.total)} minus Expenses KSh {fmt(pnl.expenses.total)}
                      </p>
                    </div>
                    <div className={`text-right rounded-xl px-6 py-3 ${pnl.net_profit >= 0 ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200"}`}>
                      <p className={`text-3xl font-black ${pnl.net_profit >= 0 ? "text-[#059669]" : "text-red-600"}`}>
                        {pnl.net_profit >= 0 ? "+" : "-"}KSh {fmt(Math.abs(pnl.net_profit))}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">{pnl.profit_margin}% profit margin</p>
                    </div>
                  </div>
                  <div className="mt-4 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${pnl.net_profit >= 0 ? "bg-[#059669]" : "bg-red-500"}`}
                      style={{ width: Math.min(Math.abs(pnl.profit_margin), 100) + "%" }} />
                  </div>
                </div>
              </div>
            )}

            {pnlTab === "all_loans" && (
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <p className="font-semibold text-[#0B2545] text-sm">All Loans with Payments in {MONTHS[pnl.month-1]} {pnl.year}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Includes loans from previous months still being repaid</p>
                </div>
                <div className="grid grid-cols-3 gap-4 p-5 border-b border-gray-100">
                  {[
                    { label:"Loans with Payments", val:String(pnl.breakdown2_all_loans?.length || 0), color:"#1565C0", bg:"#EAF2FB" },
                    { label:"Total Collected", val:"KSh " + fmt(pnl.income.repayments.total), color:"#1565C0", bg:"#EAF2FB" },
                    { label:"Interest Earned", val:"KSh " + fmt(pnl.income.repayments.interest), color:"#059669", bg:"#D1FAE5" },
                  ].map(k => (
                    <div key={k.label} className="rounded-xl p-3" style={{ backgroundColor: k.bg }}>
                      <p className="text-xs text-gray-500">{k.label}</p>
                      <p className="text-lg font-bold mt-0.5" style={{ color: k.color }}>{k.val}</p>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["Customer","Loan #","Loan Date","Loan Amount","Payments","Total Paid","Interest Earned","Principal"].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pnl.breakdown2_all_loans?.map((row: any) => {
                        const isNewLoan = new Date(row.loan_date).getMonth() + 1 === pnl.month && new Date(row.loan_date).getFullYear() === pnl.year;
                        return (
                          <tr key={row.loan_id} className={`hover:bg-gray-50 cursor-pointer transition-colors ${isNewLoan ? "bg-blue-50/30" : ""}`}
                            onClick={() => router.push(`/loans/${row.loan_id}`)}>
                            <td className="px-4 py-3 font-medium text-[#0B2545]">{row.customer_name}</td>
                            <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{row.loan_id}
                              {isNewLoan && <span className="ml-1 text-[9px] bg-blue-100 text-blue-600 px-1 rounded">New</span>}
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                              {new Date(row.loan_date).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-800">KSh {fmt(row.amount)}</td>
                            <td className="px-4 py-3 text-center">
                              <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded-full font-semibold">{row.payment_count}</span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#1565C0]">KSh {fmt(row.total_paid)}</td>
                            <td className="px-4 py-3 font-semibold text-[#059669]">KSh {fmt(row.interest_paid)}</td>
                            <td className="px-4 py-3 text-gray-400">KSh {fmt(row.principal_paid)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#0B2545]">
                      <tr>
                        <td colSpan={5} className="px-4 py-3 text-white font-bold text-xs">TOTAL</td>
                        <td className="px-4 py-3 text-blue-300 font-bold text-xs">KSh {fmt(pnl.income.repayments.total)}</td>
                        <td className="px-4 py-3 text-green-300 font-bold text-xs">KSh {fmt(pnl.income.repayments.interest)}</td>
                        <td className="px-4 py-3 text-gray-400 font-bold text-xs">KSh {fmt(pnl.income.repayments.principal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {pnlTab === "new_loans" && pnl.breakdown3_new_loans && (
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <p className="font-semibold text-[#0B2545] text-sm">New Loans Disbursed in {MONTHS[pnl.month-1]} {pnl.year}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Only loans issued this month and payments made during this month</p>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-5 border-b border-gray-100">
                  {[
                    { label:"New Loans", val:String(pnl.breakdown3_new_loans.summary.loan_count), color:"#1565C0", bg:"#EAF2FB" },
                    { label:"Total Disbursed", val:"KSh " + fmt(pnl.breakdown3_new_loans.summary.total_disbursed), color:"#1565C0", bg:"#EAF2FB" },
                    { label:"Collected Back", val:"KSh " + fmt(pnl.breakdown3_new_loans.summary.total_paid_back), color:"#059669", bg:"#D1FAE5" },
                    { label:"Interest Earned", val:"KSh " + fmt(pnl.breakdown3_new_loans.summary.total_interest_earned), color:"#7C3AED", bg:"#EDE9FE" },
                  ].map(k => (
                    <div key={k.label} className="rounded-xl p-3" style={{ backgroundColor: k.bg }}>
                      <p className="text-xs text-gray-500">{k.label}</p>
                      <p className="text-base font-bold mt-0.5" style={{ color: k.color }}>{k.val}</p>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["Customer","Loan #","Disbursed","Loan Amount","Expected Total","Paid This Month","Interest Earned","Remaining"].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pnl.breakdown3_new_loans.loans.map((row: any) => (
                        <tr key={row.loan_id} className="hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => router.push(`/loans/${row.loan_id}`)}>
                          <td className="px-4 py-3 font-medium text-[#0B2545]">{row.customer_name}</td>
                          <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{row.loan_id}</td>
                          <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                            {new Date(row.loan_date).toLocaleDateString("en-KE",{day:"numeric",month:"short"})}
                          </td>
                          <td className="px-4 py-3 font-medium text-gray-800">KSh {fmt(row.amount)}</td>
                          <td className="px-4 py-3 text-gray-600">KSh {fmt(row.total_amount)}</td>
                          <td className="px-4 py-3 font-semibold text-[#1565C0]">
                            {parseFloat(row.total_paid) > 0 ? `KSh ${fmt(row.total_paid)}` : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#059669]">
                            {parseFloat(row.interest_paid) > 0 ? `KSh ${fmt(row.interest_paid)}` : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-4 py-3">
                            {row.status === "paid"
                              ? <span className="text-[#059669] font-semibold text-xs bg-green-50 px-2 py-1 rounded-lg">Fully Paid</span>
                              : <span className="text-red-600 font-semibold">KSh {fmt(row.current_balance)}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#0B2545]">
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-white font-bold text-xs">TOTAL ({pnl.breakdown3_new_loans.summary.loan_count} loans)</td>
                        <td className="px-4 py-3 text-white font-bold text-xs">KSh {fmt(pnl.breakdown3_new_loans.loans.reduce((s:number,r:any)=>s+parseFloat(r.total_amount||0),0))}</td>
                        <td className="px-4 py-3 text-blue-300 font-bold text-xs">KSh {fmt(pnl.breakdown3_new_loans.summary.total_paid_back)}</td>
                        <td className="px-4 py-3 text-green-300 font-bold text-xs">KSh {fmt(pnl.breakdown3_new_loans.summary.total_interest_earned)}</td>
                        <td className="px-4 py-3 text-red-300 font-bold text-xs">KSh {fmt(pnl.breakdown3_new_loans.loans.reduce((s:number,r:any)=>s+parseFloat(r.current_balance||0),0))}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {pnlTab === "bad_debt" && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label:"Total Written Off", val:"KSh " + (writtenOff.totalWrittenOff||0).toLocaleString(), sub:(writtenOff.loans?.length||0)+" loans", color:"#DC2626", bg:"#FEE2E2", border:"#FECACA" },
                    { label:"Total Recovered", val:"KSh " + (writtenOff.totalRecovered||0).toLocaleString(), sub:"Payments received", color:"#059669", bg:"#D1FAE5", border:"#A7F3D0" },
                    { label:"Net Bad Debt Loss", val:"KSh " + ((writtenOff.totalWrittenOff||0)-(writtenOff.totalRecovered||0)).toLocaleString(), sub:"Unrecovered amount", color:"#D97706", bg:"#FEF3C7", border:"#FDE68A" },
                  ].map(k => (
                    <div key={k.label} className="bg-white rounded-2xl border p-4" style={{ borderColor: k.border }}>
                      <p className="text-xs text-gray-500 font-medium">{k.label}</p>
                      <p className="text-xl font-bold mt-1" style={{ color: k.color }}>{k.val}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{k.sub}</p>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <p className="font-semibold text-[#0B2545] text-sm">Written-Off Loans</p>
                  </div>
                  {!writtenOff.loans?.length ? (
                    <div className="text-center py-16 text-gray-400 text-sm">No written-off loans</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            {["Loan #","Customer","Written Off","Recovered","Net Loss","Date","Recovery Action"].map(h => (
                              <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {writtenOff.loans?.map((loan: any) => (
                            <tr key={loan.id} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{loan.id}</td>
                              <td className="px-4 py-3 font-medium text-gray-800">{loan.customer_name}</td>
                              <td className="px-4 py-3 font-bold text-red-600">KSh {parseFloat(loan.written_off_amount||0).toLocaleString()}</td>
                              <td className="px-4 py-3 font-semibold text-[#059669]">KSh {parseFloat(loan.recovered_amount||0).toLocaleString()}</td>
                              <td className="px-4 py-3 font-semibold text-[#D97706]">
                                KSh {(parseFloat(loan.written_off_amount||0)-parseFloat(loan.recovered_amount||0)).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                                {loan.written_off_at ? new Date(loan.written_off_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}) : "—"}
                              </td>
                              <td className="px-4 py-3">
                                {showRecoveryForm === loan.id ? (
                                  <div className="flex flex-col gap-2 min-w-[220px]">
                                    <input type="number" placeholder="Recovery amount (KSh)"
                                      value={recoveryForm.amount}
                                      onChange={e => setRecoveryForm({...recoveryForm, amount: e.target.value})}
                                      className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs w-full focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                                    <input type="text" placeholder="Transaction code (optional)"
                                      value={recoveryForm.transaction_code}
                                      onChange={e => setRecoveryForm({...recoveryForm, transaction_code: e.target.value})}
                                      className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs w-full focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
                                    <div className="flex gap-1.5">
                                      <button onClick={() => handleBadDebtRecovery(loan.id)} disabled={submittingRecovery}
                                        className="bg-[#059669] hover:bg-[#047857] text-white px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 transition-colors">
                                        {submittingRecovery ? "..." : "Post Recovery"}
                                      </button>
                                      <button onClick={() => setShowRecoveryForm(null)}
                                        className="bg-gray-100 hover:bg-gray-200 text-gray-600 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors">
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button onClick={() => setShowRecoveryForm(loan.id)}
                                    className="bg-[#EAF2FB] hover:bg-[#BFDBFE] text-[#1565C0] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors">
                                    + Record Recovery
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "pnl" && !pnl && (
          <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center">
            <p className="text-gray-500 font-medium">No P&L data for this period</p>
            <p className="text-gray-400 text-sm mt-1">Record expenses and loan activity to generate the P&L report</p>
          </div>
        )}

      </div>
    </Layout>
  );
}