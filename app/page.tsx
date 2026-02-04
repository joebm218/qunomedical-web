"use client";
import React, { useEffect, useState, useRef, useCallback } from "react";
import { Line, Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import {
  Upload,
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Download,
  Filter,
  LucideIcon,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

interface StatusConfig {
  icon: LucideIcon;
  label: string;
  color: string;
  text: string;
  ring: string;
}

// CSV VALIDATION CONFIG
const EXPECTED_HEADERS = [
  "patient_id",
  "event_type",
  "event_date",
  "department",
  "provider",
  "notes",
];

interface Aggregates {
  weekly: Array<{ period: number; count: number }>;
  monthly: Array<{ period: number; count: number }>;
  yearly: Array<{ period: number; count: number }>;
}

const ProfessionalDashboard = () => {
  const [jobId, setJobId] = useState<string | null>(null);
  const [aggregates, setAggregates] = useState<Aggregates | null>(null);
  const [rowsProcessed, setRowsProcessed] = useState(0);
  const [errors, setErrors] = useState(0);
  const [jobStatus, setJobStatus] = useState<
    "idle" | "processing" | "finished" | "error"
  >("idle");
  const [processMessage, setProcessMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [activeTimeframe, setActiveTimeframe] = useState<
    "weekly" | "monthly" | "yearly"
  >("weekly");
  const [selectedFileName, setSelectedFileName] = useState("");
  const chartRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isSemiDark, setIsSemiDark] = useState<boolean>(() => {
  if (typeof window === "undefined") return true;
  const saved = window.localStorage.getItem("semiDarkMode");
  if (saved === "true") return true;
  if (saved === "false") return false;
  return true; // default = semi‑dark
});

const toggleSemiDark = useCallback(() => {
  setIsSemiDark(prev => {
    const next = !prev;
    if (typeof window !== "undefined") {
      window.localStorage.setItem("semiDarkMode", next ? "true" : "false");
    }
    return next;
  });
}, []);


  // Status configuration
  const statusConfig: Record<string, StatusConfig> = {
    idle: {
      icon: Upload,
      label: "Ready to upload",
      color: "bg-gradient-to-r from-slate-50 to-slate-100",
      text: "text-slate-600",
      ring: "ring-slate-200",
    },
    processing: {
      icon: Activity,
      label: "Processing data",
      color: "bg-gradient-to-r from-amber-50 to-orange-50",
      text: "text-amber-600",
      ring: "ring-amber-200",
    },
    finished: {
      icon: CheckCircle2,
      label: "Analysis complete",
      color: "bg-gradient-to-r from-emerald-50 to-teal-50",
      text: "text-emerald-600",
      ring: "ring-emerald-200",
    },
    error: {
      icon: XCircle,
      label: "Processing failed",
      color: "bg-gradient-to-r from-rose-50 to-red-50",
      text: "text-rose-600",
      ring: "ring-rose-200",
    },
  };

  // CSV VALIDATION HELPERS
  const readFirstLine = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const text = reader.result as string;
        const firstLine = text.split(/\r?\n/)[0]?.trim() || "";
        resolve(firstLine);
      };
      reader.readAsText(file.slice(0, 64 * 1024));
    });
  };

  const validateHeaders = (headerLine: string): string | null => {
    console.log("Validating headers:", headerLine);
    const headers = headerLine.split(",").map((h) => h.trim().toLowerCase());
    const missing = EXPECTED_HEADERS.filter(
      (h) => !headers.includes(h.toLowerCase()),
    );
    if (missing.length) {
      return `Missing required columns: ${missing.join(", ")}`;
    }
    return null;
  };

  // Reset everything
  const resetDashboard = useCallback(() => {
    setJobId(null);
    setAggregates(null);
    setRowsProcessed(0);
    setErrors(0);
    setJobStatus("idle");
    setProcessMessage("");
    setSelectedFileName("");
    setActiveTimeframe("weekly");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  // FILE UPLOAD WITH VALIDATION
  const handleUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const file = fileInputRef.current?.files?.[0];
    if (!file) return;

    // Basic file checks
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setJobStatus("error");
      setProcessMessage("Please upload a .csv file only.");
      return;
    }

    if (file.size === 0) {
      setJobStatus("error");
      setProcessMessage("The file is empty.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      // 5MB limit
      setJobStatus("error");
      setProcessMessage("File too large. Maximum 5MB allowed.");
      return;
    }

    // Header validation
    try {
      setProcessMessage("Validating CSV headers...");
      const headerLine = await readFirstLine(file);
      const headerError = validateHeaders(headerLine);

      if (headerError) {
        setJobStatus("error");
        setProcessMessage(`Invalid CSV: ${headerError}`);
        return;
      }

      setSelectedFileName(file.name);
      setProcessMessage("Headers validated. Uploading...");
    } catch (err) {
      setJobStatus("error");
      setProcessMessage("Could not read CSV file for validation.");
      return;
    }

    // Upload to backend
    setIsUploading(true);
    resetDashboard();
    setJobStatus("processing");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/upload`, {
        method: "POST",
        body: formData,
        headers: {
          "X-API-Key": `${process.env.NEXT_PUBLIC_API_KEY}`,
        },
      });

      if (!res.ok) throw new Error(`Upload failed: ${res.status}`);

      const data = await res.json();
      setJobId(data.jobId);
      setProcessMessage("File uploaded successfully. Processing started...");
    } catch (err: any) {
      console.error("Upload error:", err);
      setJobStatus("error");
      setProcessMessage(err.message || "Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  // Polling for job status
  useEffect(() => {
    if (!jobId) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/status/${jobId}`, {
          headers: {
            "X-API-Key": `${process.env.NEXT_PUBLIC_API_KEY}`,
          },
        });
        if (!res.ok) return;
        const job = await res.json();

        setRowsProcessed(job.rowsProcessed || 0);
        setErrors(job.errors || 0);
        setJobStatus(job.status || "processing");
        setProcessMessage(job.message || "Processing...");
        setAggregates(job.aggregates);
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [jobId]);

  // Chart data
  const chartData = {
    labels:
      aggregates?.[activeTimeframe]?.map((d: any) =>
        activeTimeframe === "weekly"
          ? `Week ${d.period}`
          : activeTimeframe === "monthly"
            ? `${Math.floor(d.period / 100)}-${String(d.period % 100).padStart(2, "0")}`
            : String(d.period),
      ) || [],
    datasets: [
      {
        label: `${activeTimeframe.charAt(0).toUpperCase() + activeTimeframe.slice(1)} Events`,
        data: aggregates?.[activeTimeframe]?.map((d: any) => d.count) || [],
        borderColor: "#3B82F6",
        backgroundColor: "rgba(59, 130, 246, 0.1)",
        tension: 0.4,
        pointBackgroundColor: "#3B82F6",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const },
      title: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0,0,0,0.04)" },
        ticks: { color: "#6B7280" },
      },
      x: {
        grid: { display: false },
        ticks: { color: "#6B7280" },
      },
    },
  };

  // Export functions
  const exportPNG = useCallback(() => {
    if (chartRef.current) {
      const link = document.createElement("a");
      link.href = chartRef.current.toBase64Image();
      link.download = `patient-trends-${activeTimeframe}-${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
    }
  }, [activeTimeframe]);

  const exportPDF = useCallback(() => {
    const doc = new jsPDF("l", "mm", "a4");
    doc.setFontSize(20);
    doc.text(`${activeTimeframe.toUpperCase()} Patient Event Trends`, 20, 25);

    if (chartRef.current) {
      const imgData = chartRef.current.toBase64Image();
      doc.addImage(imgData, "PNG", 20, 35, 265, 140);
    }

    autoTable(doc, {
      startY: 185,
      head: [["Period", "Event Count"]],
      body:
        aggregates?.[activeTimeframe]?.map((d: any) => [d.period, d.count]) ||
        [],
      theme: "grid",
      headStyles: { fillColor: [59, 130, 246] },
    });

    doc.save(
      `patient-trends-${activeTimeframe}-${new Date().toISOString().slice(0, 10)}.pdf`,
    );
  }, [aggregates, activeTimeframe]);

  return (
    // <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 p-6 md:p-8">
      <div
  className={`min-h-screen p-6 md:p-8 transition-all duration-500 ${
    isSemiDark
      ? "bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-slate-100"
      : "bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 text-slate-900"
  }`}
>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-10 text-center">
          <h1 className="text-4xl md:text-5xl font-black bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-900 bg-clip-text text-transparent mb-4">
            Patient Event Analytics
          </h1>
          <p className="text-xl  font-medium max-w-2xl mx-auto">
            Real-time CSV analysis with validation, streaming processing, and
            interactive trend visualization
          </p>
        </div>

        {/* Upload Form */}
        {/* <div className="bg-white/80 backdrop-blur-xl shadow-2xl border border-white/50 rounded-3xl p-8 mb-8"> */}
         <div
  className={`backdrop-blur-xl shadow-2xl rounded-3xl p-8 border transition-all duration-300 ${
    isSemiDark
      ? "bg-slate-800/90 border-slate-700/50 shadow-slate-900/50 text-slate-100"
      : "bg-white/80 border-white/50 shadow-2xl text-slate-900"
  }`}
>
          <form
            onSubmit={handleUpload}
            className="flex flex-col lg:flex-row gap-6 items-end"
          >
            <div className="flex-1">
              <label className="block text-sm font-semibold  mb-3 flex items-center gap-2">
                <Upload className="w-4 h-4" /> Patient Events CSV
              </label>
              <div className="relative">
                <input
                  ref={fileInputRef}
                  name="file"
                  type="file"
                  accept=".csv"
                  required
                  className="w-full p-5 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 hover:border-blue-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all duration-200 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 peer"
                  disabled={jobStatus === "processing" || isUploading}
                />
                {selectedFileName && (
                  <div className="absolute inset-0 bg-white/90 backdrop-blur-sm rounded-2xl flex items-center px-4 pointer-events-none peer-focus:hidden">
                    <div className="flex items-center gap-2 text-sm text-slate-700 truncate">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span className="truncate">{selectedFileName}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={jobStatus === "processing" || isUploading}
              className="group relative px-10 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-lg rounded-2xl shadow-xl hover:from-blue-700 hover:to-indigo-700 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-3 whitespace-nowrap"
            >
              {isUploading ? (
                <>
                  <Activity className="w-5 h-5 animate-spin" />
                  Validating...
                </>
              ) : jobStatus === "processing" ? (
                <>
                  <Activity className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Upload className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  Analyze CSV
                </>
              )}
            </button>
          </form>

          {/* Reset Button */}
          {(jobStatus === "finished" || jobStatus === "error") && (
            <div className="mt-6 pt-6 border-t border-slate-200">
              <button
                onClick={resetDashboard}
                className="inline-flex items-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-all duration-200 border border-slate-200 hover:border-slate-300"
              >
                <RefreshCw className="w-4 h-4" />
                New Analysis
              </button>
            </div>
          )}
        </div>

        {/* Processing Status */}
        {jobStatus !== "idle" && (
          <div className="bg-white/80 backdrop-blur-xl shadow-2xl border border-white/50 rounded-3xl p-8 mb-8">
            <div className="flex flex-col lg:flex-row gap-8 items-start lg:items-center">
              <div className="flex items-center gap-4 mb-6 lg:mb-0 flex-1">
                <div
                  className={`p-3 rounded-2xl ${statusConfig[jobStatus].color} ${statusConfig[jobStatus].ring}`}
                >
                  {React.createElement(statusConfig[jobStatus].icon, {
                    className: `w-7 h-7 ${statusConfig[jobStatus].text}`,
                  })}
                </div>
                <div>
                  <div
                    className={`text-2xl font-black ${
                      statusConfig[jobStatus].text.includes("emerald")
                        ? "text-emerald-900"
                        : statusConfig[jobStatus].text.includes("rose")
                          ? "text-rose-900"
                          : "text-slate-900"
                    }`}
                  >
                    {statusConfig[jobStatus].label}
                  </div>
                  <p className="text-slate-600 mt-1">{processMessage}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="text-center p-6 bg-gradient-to-b from-slate-50 to-slate-100 rounded-2xl border border-slate-200">
                  <div className="text-4xl font-black text-blue-600">
                    {rowsProcessed.toLocaleString()}
                  </div>
                  <div className="text-sm font-semibold text-slate-600 mt-1">
                    Rows Processed
                  </div>
                </div>
                <div className="text-center p-6 bg-gradient-to-b from-slate-50 to-slate-100 rounded-2xl border border-slate-200">
                  <div
                    className={`text-4xl font-black ${errors > 0 ? "text-rose-600" : "text-emerald-600"}`}
                  >
                    {errors.toLocaleString()}
                  </div>
                  <div className="text-sm font-semibold text-slate-600 mt-1">
                    Validation Errors
                  </div>
                </div>
                <div className="text-center p-6 bg-gradient-to-b from-slate-50 to-slate-100 rounded-2xl border border-slate-200">
                  <div className="text-3xl font-black text-slate-900">
                    {(
                      (rowsProcessed / Math.max(rowsProcessed + errors, 1)) *
                      100
                    ).toFixed(1)}
                    %
                  </div>
                  <div className="text-sm font-semibold text-slate-600 mt-1">
                    Success Rate
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Charts */}
        {jobStatus === "finished" &&
          aggregates &&
          aggregates[activeTimeframe]?.length > 0 && (
            <div>
              {/* Controls */}
              <div className="bg-white/80 backdrop-blur-xl shadow-2xl border border-white/50 rounded-3xl p-8 mb-8">
                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Filter className="w-5 h-5 text-slate-500" />
                    <select
                      value={activeTimeframe}
                      onChange={(e) =>
                        setActiveTimeframe(e.target.value as any)
                      }
                      className="px-4 py-3 text-lg font-semibold border-2 border-slate-200 rounded-xl bg-white/50 hover:border-blue-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all duration-200"
                    >
                      <option value="weekly">📊 Weekly Trends</option>
                      <option value="monthly">📈 Monthly Trends</option>
                      <option value="yearly">📉 Yearly Trends</option>
                    </select>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={exportPNG}
                      className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-emerald-700 shadow-lg hover:shadow-xl transition-all duration-200"
                    >
                      <Download className="w-4 h-4" /> PNG
                    </button>
                    <button
                      onClick={exportPDF}
                      className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-500 to-purple-600 text-white font-semibold rounded-xl hover:from-purple-600 hover:to-purple-700 shadow-lg hover:shadow-xl transition-all duration-200"
                    >
                      <Download className="w-4 h-4" /> PDF
                    </button>
                  </div>
                </div>
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <div className="bg-white/80 backdrop-blur-xl shadow-2xl border border-white/50 rounded-3xl p-8">
                  <h3 className="text-2xl font-black text-slate-900 mb-8 flex items-center gap-3">
                    📈 Trend Analysis
                  </h3>
                  <div className="h-[500px]">
                    <Line
                      ref={chartRef}
                      data={chartData}
                      options={chartOptions}
                    />
                  </div>
                </div>
                <div className="bg-white/80 backdrop-blur-xl shadow-2xl border border-white/50 rounded-3xl p-8">
                  <h3 className="text-2xl font-black text-slate-900 mb-8 flex items-center gap-3">
                    🔄 Period Comparison
                  </h3>
                  <div className="h-[500px]">
                    <Bar
                      data={{
                        labels: chartData.labels.slice(-6),
                        datasets: [
                          {
                            label: "Current Period",
                            data: chartData.datasets[0].data.slice(-6),
                            backgroundColor: "rgba(59, 130, 246, 0.8)",
                            borderRadius: 8,
                            borderSkipped: false,
                          },
                          {
                            label: "Previous Period",
                            data:
                              chartData.datasets[0].data.slice(-12, -6) || [],
                            backgroundColor: "rgba(99, 102, 241, 0.8)",
                            borderRadius: 8,
                            borderSkipped: false,
                          },
                        ],
                      }}
                      options={chartOptions}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
      </div>
    </div>
  );
};

export default ProfessionalDashboard;
