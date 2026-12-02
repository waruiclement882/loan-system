"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "../components/Layout";

const API = "https://loan-system-h794.onrender.com";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function PARPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("dues");
  const [parData, setParData] = useState<any>(null);
  const [dueData, setDueData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dueLoading, setDueLoading] = useState(false);
  const [filterMode, setFilterMode] = useState<"week"|"date"|"month">("week");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
  const headers = { Authorization: "Bearer " + token };

  useEffect(() => {
    if (!token) { router.push("/login"); return; }
    loadPar(); loadDues();
  }, []);

  const loadPar = async () => {
    try {
      const res = await fetch(API + "/api/reports/par", { headers });
      const data = await res.json();
      setParData(data);
    } catch { }
    setLoading(false);
  };

  const loadDues = async (mode?: string, date?: string, month?: number, year?: number) => {
    setDueLoading(true);
    try {
      const m = mode || filterMode;
      const d = date !== undefined ? date : selectedDate;
      const mo = month || selectedMonth;
      const yr = year || selectedYear;
      let url = API + "/api/reports/due-this-week";
      if (m === "date" && d) url += "?date=" + d;
      else if (m === "month") url += "?month=" + mo + "&year=" + yr;
      const res = await fetch(url, { headers });
      const data = await res.json();
      setDueData(Array.isArray(data) ? data : []);
    } catch { setDueData([]); }
    setDueLoading(false);
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getDayLabel = (dateStr: string) => {
    const d = new Date(dateStr);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diff === 0) return { label: "Today", color: "bg-orange-100 text-orange-700 border-orange-200" };
    if (diff === 1) return { label: "Tomorrow", color: "bg-amber-100 text-amber-700 border-amber-200" };
    if (diff < 0) return { label: Math.abs(diff) + "d overdue", color: "bg-red-200 text-red-800 border-red-300" };
    return { label: d.toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short" }), color: "bg-blue-50 text-blue-700 border-blue-200" };
  };

  const overdueLoans = parData?.loans?.filter((l: any) => l.is_overdue) || [];
  const totalDueAmount = dueData.reduce((s: number, d: any) => s + parseFloat(d.amount_due || 0), 0);
  const totalPaidAmount = dueData.reduce((s: number, d: any) => s + parseFloat(d.amount_paid || 0), 0);
  const parRate = parseFloat(parData?.par || 0);
  const parColor = parRate === 0 ? "#059669" : parRate < 5 ? "#D97706" : "#DC2626";
  const parBg = parRate === 0 ? "#D1FAE5" : parRate < 5 ? "#FEF3C7" : "#FEE2E2";
  const parLabel = parRate === 0 ? "Excellent" : parRate < 5 ? "Acceptable" : "High Risk";
  const years = Array.from({ length: 3 }, (_, i) => new Date().getFullYear() - 1 + i);
  const fmt = (n: any) => "KSh " + parseFloat(n || 0).toLocaleString();

  const groupedByDate = dueData.reduce((acc: any, inst: any) => {
    const dateKey = new Date(inst.due_date).toISOString().split("T")[0];
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(inst);
    return acc;
  }, {});

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  );

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B2545]">Loan Monitoring & PAR</h1>
            <p className="text-xs text-gray-400 mt-0.5">Portfolio at Risk analysis and due payment tracking</p>
          </div>
          <button onClick={() => { loadPar(); loadDues(); }} className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 px-4 py-2 rounded-xl text-sm font-medium">Refresh</button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <p className="text-xs text-gray-400 font-medium">Dues Shown</p>
            <p className="text-2xl font-bold text-[#1565C0] mt-1">{dueData.length}</p>
            <p className="text-xs text-gray-400 mt-0.5">{fmt(totalDueAmount)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <p className="text-xs text-gray-400 font-medium">Collected</p>
            <p className="text-2xl font-bold text-[#059669] mt-1">{fmt(totalPaidAmount)}</p>
            <p className="text-xs text-gray-400 mt-0.5">{totalDueAmount > 0 ? ((totalPaidAmount/totalDueAmount)*100).toFixed(0) : 0}% of shown</p>
          </div>
          <div className="bg-white rounded-2xl border border-red-100 p-4 shadow-sm">
            <p className="text-xs text-red-400 font-medium">Overdue Loans</p>
            <p className="text-2xl font-bold text-red-600 mt-1">{overdueLoans.length}</p>
            <p className="text-xs text-red-400 mt-0.5">{fmt(parData?.overdueBalance)}</p>
          </div>
          <div className="rounded-2xl border p-4 shadow-sm" style={{ backgroundColor: parBg, borderColor: parColor + "40" }}>
            <p className="text-xs font-medium" style={{ color: parColor }}>PAR Rate</p>
            <p className="text-2xl font-bold mt-1" style={{ color: parColor }}>{parRate.toFixed(1)}%</p>
            <p className="text-xs mt-0.5" style={{ color: parColor }}>{parLabel}</p>
          </div>
        </div>

        {parData && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div>
                <p className="font-semibold text-[#0B2545] text-sm">Portfolio Quality Indicator</p>
                <p className="text-xs text-gray-400 mt-0.5">CBK Kenya: PAR less than 5% acceptable, above 10% critical</p>
              </div>
              <div className="flex gap-2 text-xs">
                {[{ label:"0-5% Good", color:"#059669", bg:"#D1FAE5" },{ label:"5-10% Watch", color:"#D97706", bg:"#FEF3C7" },{ label:"10%+ Critical", color:"#DC2626", bg:"#FEE2E2" }].map(r => (
                  <span key={r.label} className="px-2 py-1 rounded-full font-medium" style={{ backgroundColor: r.bg, color: r.color }}>{r.label}</span>
                ))}
              </div>
            </div>
            <div className="relative h-6 bg-gray-100 rounded-full overflow-hidden">
              <div className="absolute left-0 top-0 h-full bg-gradient-to-r from-green-400 via-amber-400 to-red-500 w-full opacity-30 rounded-full" />
              <div className="absolute left-0 top-0 h-full rounded-full transition-all" style={{ width: Math.min(parRate * 5, 100) + "%", backgroundColor: parColor }} />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-bold text-white drop-shadow">PAR = {parRate.toFixed(2)}%</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4">
              {[
                { label:"Total Portfolio", val:fmt(parData.totalPortfolio), color:"#1565C0" },
                { label:"Overdue Balance", val:fmt(parData.overdueBalance), color:"#DC2626" },
                { label:"Provision Required (50%)", val:fmt(parseFloat(parData.overdueBalance||0)*0.5), color:"#D97706" },
              ].map(k => (
                <div key={k.label} className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-400">{k.label}</p>
                  <p className="text-base font-bold mt-0.5" style={{ color: k.color }}>{k.val}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 mb-5 flex-wrap">
          {[
            { key:"dues", label:"Due Payments", count:dueData.length },
            { key:"overdue", label:"Overdue Loans", count:overdueLoans.length },
            { key:"aging", label:"Aging Analysis", count:null },
          ].map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={"px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 " + (activeTab === tab.key ? "bg-[#0B2545] text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50")}>
              {tab.label}
              {tab.count !== null && tab.count > 0 && (
                <span className={"text-xs px-2 py-0.5 rounded-full font-bold " + (activeTab === tab.key ? "bg-white/20 text-white" : tab.key === "overdue" ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700")}>{tab.count}</span>
              )}
            </button>
          ))}
        </div>

        {activeTab === "dues" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3 flex-wrap">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">View</span>
              <div className="flex gap-1">
                {[{ key:"week", label:"This Week" },{ key:"date", label:"By Date" },{ key:"month", label:"By Month" }].map(m => (
                  <button key={m.key} onClick={() => { setFilterMode(m.key as "week"|"date"|"month"); loadDues(m.key); }}
                    className={"px-3 py-1.5 rounded-lg text-xs font-semibold " + (filterMode === m.key ? "bg-[#0B2545] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}>
                    {m.label}
                  </button>
                ))}
              </div>
              {filterMode === "date" && (
                <input type="date" value={selectedDate}
                  onChange={e => { setSelectedDate(e.target.value); loadDues("date", e.target.value); }}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30" />
              )}
              {filterMode === "month" && (
                <div className="flex gap-2">
                  <select value={selectedMonth} onChange={e => { setSelectedMonth(parseInt(e.target.value)); loadDues("month", undefined, parseInt(e.target.value), selectedYear); }}
                    className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                    {MONTHS.map((m, i) => <option key={i+1} value={i+1}>{m}</option>)}
                  </select>
                  <select value={selectedYear} onChange={e => { setSelectedYear(parseInt(e.target.value)); loadDues("month", undefined, selectedMonth, parseInt(e.target.value)); }}
                    className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30">
                    {years.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              )}
            </div>

            {dueLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-6 h-6 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : Object.keys(groupedByDate).length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center">
                <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
                <p className="text-gray-500 font-medium text-sm">No dues found for this period</p>
              </div>
            ) : (
              Object.entries(groupedByDate).sort().map(([date, insts]: any) => {
                const dayInfo = getDayLabel(date);
                const dayTotal = insts.reduce((s: number, i: any) => s + parseFloat(i.amount_due || 0), 0);
                const dayPaid = insts.reduce((s: number, i: any) => s + parseFloat(i.amount_paid || 0), 0);
                return (
                  <div key={date} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                    <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-3">
                        <span className={"text-xs font-semibold px-3 py-1 rounded-full border " + dayInfo.color}>{dayInfo.label}</span>
                        <span className="text-sm font-medium text-gray-600">{new Date(date).toLocaleDateString("en-KE",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</span>
                      </div>
                      <div className="flex gap-3 text-xs">
                        <span className="text-gray-500">Due: <span className="font-bold text-gray-800">{fmt(dayTotal)}</span></span>
                        <span className="text-gray-500">Paid: <span className="font-bold text-[#059669]">{fmt(dayPaid)}</span></span>
                        <span className="text-gray-500">Pending: <span className="font-bold text-red-600">{fmt(dayTotal - dayPaid)}</span></span>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>{["Customer","Phone","Loan","Week","Amount Due","Amount Paid","Balance","Status"].map(h => (
                            <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                          ))}</tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {insts.map((inst: any) => {
                            const paid = parseFloat(inst.amount_paid || 0);
                            const due = parseFloat(inst.amount_due || 0);
                            const bal = due - paid;
                            const isPaid = inst.status === "paid" || bal <= 0;
                            return (
                              <tr key={inst.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push("/loans/" + inst.loan_id)}>
                                <td className="px-4 py-2.5 font-medium text-gray-800">{inst.customer_name}</td>
                                <td className="px-4 py-2.5 text-xs text-gray-500">{inst.phone || "-"}</td>
                                <td className="px-4 py-2.5 text-xs font-mono text-[#1565C0]">#{inst.loan_id}</td>
                                <td className="px-4 py-2.5 text-xs text-gray-500">Wk {inst.installment_no || inst.week_number || "-"}</td>
                                <td className="px-4 py-2.5 font-semibold text-gray-800">{fmt(due)}</td>
                                <td className="px-4 py-2.5 font-semibold text-[#059669]">{fmt(paid)}</td>
                                <td className="px-4 py-2.5 font-semibold text-red-600">{bal > 0 ? fmt(bal) : "-"}</td>
                                <td className="px-4 py-2.5">
                                  <span className={"text-xs px-2 py-1 rounded-full font-semibold " + (isPaid ? "bg-green-100 text-green-700" : inst.status === "partial" ? "bg-amber-100 text-amber-700" : inst.status === "overdue" ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700")}>
                                    {isPaid ? "Paid" : inst.status === "partial" ? "Partial" : inst.status === "overdue" ? "Overdue" : "Pending"}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "overdue" && (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="font-semibold text-[#0B2545] text-sm">Overdue Loans</p>
              <p className="text-xs text-gray-400 mt-0.5">Active loans with missed installments - requires immediate follow-up</p>
            </div>
            {overdueLoans.length === 0 ? (
              <div className="text-center py-16">
                <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
                <p className="text-gray-500 font-medium text-sm">No overdue loans - all loans are current</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>{["Loan #","Customer","Balance","Overdue Since","Days Overdue","Overdue Count","Risk Level"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {overdueLoans.map((loan: any) => {
                      const days = loan.days_overdue || 0;
                      const risk = days < 30 ? { label:"Watch", color:"#D97706", bg:"#FEF3C7" } :
                                   days < 60 ? { label:"Substandard", color:"#EA580C", bg:"#FFF7ED" } :
                                   days < 90 ? { label:"Doubtful", color:"#DC2626", bg:"#FEE2E2" } :
                                               { label:"Loss", color:"#7F1D1D", bg:"#FEE2E2" };
                      return (
                        <tr key={loan.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push("/loans/" + loan.id)}>
                          <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{loan.id}</td>
                          <td className="px-4 py-3 font-medium text-gray-800">{loan.customer_name}</td>
                          <td className="px-4 py-3 font-bold text-red-600">{fmt(loan.balance)}</td>
                          <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{loan.earliest_overdue ? new Date(loan.earliest_overdue).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}) : "-"}</td>
                          <td className="px-4 py-3"><span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-1 rounded-full">{days}d</span></td>
                          <td className="px-4 py-3 text-center"><span className="bg-gray-100 text-gray-700 text-xs font-semibold px-2 py-1 rounded-full">{loan.overdue_count}</span></td>
                          <td className="px-4 py-3"><span className="text-xs font-bold px-2 py-1 rounded-full" style={{ backgroundColor: risk.bg, color: risk.color }}>{risk.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#0B2545]">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-white font-bold text-xs">TOTAL OVERDUE</td>
                      <td className="px-4 py-3 text-red-300 font-bold text-xs">{fmt(parData?.overdueBalance)}</td>
                      <td colSpan={4}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "aging" && parData && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <p className="font-semibold text-[#0B2545] text-sm mb-1">Aging Bucket Analysis</p>
              <p className="text-xs text-gray-400 mb-5">CBK Kenya loan classification standard</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label:"Current (0-30d)", provision:"1%", pct:1, min:0, max:30, color:"#059669", bg:"#D1FAE5", border:"#A7F3D0" },
                  { label:"Watch (31-60d)", provision:"20%", pct:20, min:30, max:60, color:"#D97706", bg:"#FEF3C7", border:"#FDE68A" },
                  { label:"Doubtful (61-90d)", provision:"50%", pct:50, min:60, max:90, color:"#EA580C", bg:"#FFF7ED", border:"#FED7AA" },
                  { label:"Loss (90d+)", provision:"100%", pct:100, min:90, max:99999, color:"#DC2626", bg:"#FEE2E2", border:"#FECACA" },
                ].map(bucket => {
                  const loans = overdueLoans.filter((l: any) => l.days_overdue >= bucket.min && l.days_overdue < bucket.max);
                  const total = loans.reduce((s: number, l: any) => s + parseFloat(l.balance || 0), 0);
                  const provAmt = total * bucket.pct / 100;
                  return (
                    <div key={bucket.label} className="rounded-2xl border p-4" style={{ backgroundColor: bucket.bg, borderColor: bucket.border }}>
                      <p className="text-xs font-semibold" style={{ color: bucket.color }}>{bucket.label}</p>
                      <p className="text-3xl font-black mt-2" style={{ color: bucket.color }}>{loans.length}</p>
                      <p className="text-xs mt-1" style={{ color: bucket.color }}>loans</p>
                      <div className="mt-3 pt-3 border-t" style={{ borderColor: bucket.border }}>
                        <p className="text-xs" style={{ color: bucket.color }}>Outstanding: <span className="font-bold">{fmt(total)}</span></p>
                        <p className="text-xs mt-1" style={{ color: bucket.color }}>Provision ({bucket.provision}): <span className="font-bold">{fmt(provAmt)}</span></p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {overdueLoans.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <p className="font-semibold text-[#0B2545] text-sm">All Overdue Loans - Provision Schedule</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>{["Loan #","Customer","Balance","Days Overdue","Classification","Provision Required"].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {overdueLoans.sort((a: any, b: any) => b.days_overdue - a.days_overdue).map((loan: any) => {
                        const days = loan.days_overdue || 0;
                        const cls = days < 30 ? { label:"Watch", color:"#D97706", pct:1 } :
                                    days < 60 ? { label:"Substandard", color:"#EA580C", pct:20 } :
                                    days < 90 ? { label:"Doubtful", color:"#DC2626", pct:50 } :
                                                { label:"Loss", color:"#7F1D1D", pct:100 };
                        const provision = parseFloat(loan.balance || 0) * cls.pct / 100;
                        return (
                          <tr key={loan.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push("/loans/" + loan.id)}>
                            <td className="px-4 py-3 text-xs font-mono text-[#1565C0]">#{loan.id}</td>
                            <td className="px-4 py-3 font-medium text-gray-800">{loan.customer_name}</td>
                            <td className="px-4 py-3 font-bold text-red-600">{fmt(loan.balance)}</td>
                            <td className="px-4 py-3"><span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-1 rounded-full">{days}d</span></td>
                            <td className="px-4 py-3"><span className="text-xs font-bold" style={{ color: cls.color }}>{cls.label} ({cls.pct}%)</span></td>
                            <td className="px-4 py-3 font-semibold text-gray-700">{fmt(provision)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#0B2545]">
                      <tr>
                        <td colSpan={2} className="px-4 py-3 text-white font-bold text-xs">TOTAL PROVISION REQUIRED</td>
                        <td className="px-4 py-3 text-red-300 font-bold text-xs">{fmt(parData?.overdueBalance)}</td>
                        <td colSpan={2}></td>
                        <td className="px-4 py-3 text-amber-300 font-bold text-xs">
                          {fmt(overdueLoans.reduce((s: number, l: any) => {
                            const days = l.days_overdue || 0;
                            const pct = days < 30 ? 1 : days < 60 ? 20 : days < 90 ? 50 : 100;
                            return s + parseFloat(l.balance || 0) * pct / 100;
                          }, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}