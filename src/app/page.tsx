"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Rocket, Calendar, Globe, AlertCircle, Loader2, ArrowRight } from "lucide-react";

interface DomainInfo {
  domain: string;
  age: number;
  ageYears: number;
  source: string;
  createdDate: string;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DomainInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`/api/domain-age?q=${encodeURIComponent(query)}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to fetch domain info");
      }

      setResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col items-center justify-center p-6 sm:p-24">
      {/* Background Orbs */}
      <div className="absolute top-0 -left-4 w-72 h-72 bg-primary/20 rounded-full blur-[128px] pointer-events-none" />
      <div className="absolute bottom-0 -right-4 w-96 h-96 bg-secondary/10 rounded-full blur-[128px] pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-[radial-gradient(#ffffff0a_1px,transparent_1px)] [background-size:32px_32px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="z-10 w-full max-w-2xl space-y-8"
      >
        <div className="space-y-4 text-center">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass text-xs font-medium text-primary border-primary/20"
          >
            <Rocket size={14} />
            <span>Professional Domain Intelligence</span>
          </motion.div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight">
            Discover Your <span className="text-gradient">Domain's History</span>
          </h1>
          <p className="text-muted-foreground text-lg max-w-lg mx-auto">
            Get instant, accurate information about any domain's age, registration date, and origin with our high-speed lookup tool.
          </p>
        </div>

        <form onSubmit={handleSearch} className="relative group">
          <div className="absolute -inset-1 bg-gradient-to-r from-primary to-secondary rounded-2xl blur opacity-25 group-focus-within:opacity-50 transition duration-1000"></div>
          <div className="relative flex items-center glass rounded-2xl p-2 gap-2 border border-white/5">
            <div className="pl-4 text-muted-foreground">
              <Globe size={20} />
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter domain name (e.g. google.com)"
              className="flex-1 bg-transparent border-none outline-none text-lg py-3 px-2 placeholder:text-muted-foreground/50"
            />
            <button
              disabled={loading || !query}
              className="bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-all p-3 rounded-xl flex items-center justify-center min-w-[50px]"
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : <Search size={20} />}
            </button>
          </div>
        </form>

        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="glass border-accent/20 rounded-2xl p-4 flex items-start gap-3 bg-accent/5">
                <AlertCircle className="text-accent mt-0.5" size={20} />
                <div className="space-y-1">
                  <p className="font-semibold text-accent">Lookup Failed</p>
                  <p className="text-sm text-foreground/80">{error}</p>
                </div>
              </div>
            </motion.div>
          )}

          {result && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl p-8 space-y-6 border border-white/5"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="text-2xl font-bold flex items-center gap-2">
                    {result.domain}
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]"
                    />
                  </h3>
                  <p className="text-muted-foreground text-sm uppercase tracking-widest font-medium">Domain Verified</p>
                </div>
                <div className="text-right">
                  <div className="text-4xl font-extrabold text-gradient">{result.age} Years</div>
                  <p className="text-muted-foreground text-xs font-semibold">ESTABLISHED AGE</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white/5 rounded-2xl p-4 space-y-2 border border-white/5">
                  <div className="flex items-center gap-2 text-primary">
                    <Calendar size={18} />
                    <span className="text-xs font-bold uppercase tracking-wider">Creation Date</span>
                  </div>
                  <p className="text-lg font-semibold">
                    {new Date(result.createdDate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })}
                  </p>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 space-y-2 border border-white/5">
                  <div className="flex items-center gap-2 text-secondary">
                    <Rocket size={18} />
                    <span className="text-xs font-bold uppercase tracking-wider">Data Source</span>
                  </div>
                  <p className="text-lg font-semibold capitalize">{result.source}</p>
                </div>
              </div>

              <div className="pt-4 flex justify-center">
                <button className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-2 group">
                  Detailed WHOIS Report <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="pt-12 text-center text-muted-foreground/40 text-sm">
          <p>© 2024 Domain Intelligence Suite. All rights reserved.</p>
        </footer>
      </motion.div>
    </div>
  );
}
