import { useState, useEffect, useRef } from 'react';
import { Users, FileSpreadsheet, DollarSign, FileText, ArrowRight, TrendingUp, PieChart as PieChartIcon, BarChart3, Calendar, ChevronDown, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';

interface DashboardStats {
  totalCustomers: number;
  totalMonths: number;
  totalRevenue: number;
  totalEntries: number;
  recentUploads: { partner: string; month: string; year: string }[];
}

interface AnalyticsData {
  revenueTrend: { month: string; year: string; total: number }[];
  revenueByPartner: { name: string; value: number }[];
  topCustomers: { name: string; value: number }[];
  serviceDistribution: { name: string; value: number }[];
}

const COLORS = ['#4B286D', '#2B8000', '#FF8200', '#D32F2F', '#007C92'];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [partnerFilter, setPartnerFilter] = useState('All');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [partners, setPartners] = useState<string[]>(['All']);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchPartners = async () => {
      try {
        const response = await fetch('/api/partners');
        if (response.ok) {
          const data = await response.json();
          setPartners(['All', ...data.map((p: any) => p.name)]);
        }
      } catch (error) {
        console.error('Failed to fetch partners:', error);
      }
    };
    fetchPartners();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    fetchData(partnerFilter);
  }, [partnerFilter]);

  const fetchData = async (partner: string) => {
    try {
      setLoading(true);
      const [statsRes, analyticsRes] = await Promise.all([
        fetch(`/api/dashboard/stats?partner=${encodeURIComponent(partner)}`),
        fetch(`/api/dashboard/analytics?partner=${encodeURIComponent(partner)}`)
      ]);
      
      const statsData = await statsRes.json();
      const analyticsData = await analyticsRes.json();
      
      setStats(statsData);
      setAnalytics(analyticsData);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="skeleton w-12 h-12 rounded-xl"></div>
            <div>
              <div className="skeleton h-8 w-48 rounded-md mb-2"></div>
              <div className="skeleton h-4 w-64 rounded-md"></div>
            </div>
          </div>
          <div className="skeleton h-10 w-32 rounded-xl"></div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card p-6 flex items-center">
              <div className="skeleton w-12 h-12 rounded-xl mr-4"></div>
              <div className="flex-1">
                <div className="skeleton h-4 w-24 rounded-md mb-2"></div>
                <div className="skeleton h-8 w-32 rounded-md"></div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 glass-card p-6">
            <div className="skeleton h-6 w-48 rounded-md mb-6"></div>
            <div className="skeleton h-[300px] w-full rounded-xl"></div>
          </div>
          <div className="glass-card p-6">
            <div className="skeleton h-6 w-48 rounded-md mb-6"></div>
            <div className="skeleton h-[300px] w-full rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
        <div className="flex items-center gap-6">
          <div className="w-16 h-16 bg-white dark:bg-telus-card-dark rounded-[1.5rem] shadow-xl shadow-black/5 flex items-center justify-center border border-white/40 dark:border-white/5">
            <span className="text-telus-purple font-bold text-xs">TELUS</span>
          </div>
          <div>
            <h2 className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
              ProformaFlo Analytics
            </h2>
            <p className="mt-2 text-slate-500 dark:text-slate-300 font-medium">
              Advanced insights into your billing automation pipeline.
            </p>
          </div>
        </div>
        <div className="w-full md:w-72 relative" ref={dropdownRef}>
          <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-300 uppercase tracking-[0.2em] mb-3 ml-1">Filter by Partner</label>
          
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center justify-between w-full py-3.5 px-5 border border-slate-200 dark:border-white/20 bg-white dark:bg-telus-card-dark rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-telus-purple/70 transition-all duration-300 text-sm font-semibold text-slate-700 dark:text-white"
          >
            <span>{partnerFilter === 'All' ? 'All Partners' : partnerFilter}</span>
            <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-slate-300 transition-transform duration-300 ${isDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {isDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="absolute z-50 w-full mt-2 bg-white dark:bg-telus-card-dark border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl shadow-black/10 dark:shadow-black/40 overflow-hidden backdrop-blur-xl"
              >
                <div className="p-2">
                  {partners.map((partner) => (
                    <button
                      key={partner}
                      onClick={() => {
                        setPartnerFilter(partner);
                        setIsDropdownOpen(false);
                      }}
                      className={`flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 ${
                        partnerFilter === partner 
                          ? 'bg-telus-purple text-white' 
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <span>{partner === 'All' ? 'All Partners' : partner}</span>
                      {partnerFilter === partner && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <motion.div 
        variants={container}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* Total Customers */}
        <motion.div variants={item} className="glass-card p-8 group">
          <Link to="/customers" className="block">
            <div className="flex items-center justify-between mb-6">
              <div className="p-4 bg-indigo-50 dark:bg-indigo-500/10 rounded-2xl group-hover:bg-telus-purple group-hover:text-white transition-all duration-500">
                <Users className="h-7 w-7 text-telus-purple group-hover:text-white" />
              </div>
              <div className="text-slate-500 dark:text-slate-500 group-hover:text-telus-purple transition-colors">
                <ArrowRight className="h-6 w-6" />
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Total Customers</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white mt-2">{stats?.totalCustomers || 0}</h3>
            </div>
          </Link>
        </motion.div>

        {/* Total Months Processed */}
        <motion.div variants={item} className="glass-card p-8 group">
          <Link to="/dbr" className="block">
            <div className="flex items-center justify-between mb-6">
              <div className="p-4 bg-emerald-50 dark:bg-emerald-500/10 rounded-2xl group-hover:bg-telus-green group-hover:text-white transition-all duration-500">
                <FileSpreadsheet className="h-7 w-7 text-telus-green group-hover:text-white" />
              </div>
              <div className="text-slate-500 dark:text-slate-500 group-hover:text-telus-green transition-colors">
                <ArrowRight className="h-6 w-6" />
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Months Processed</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white mt-2">{stats?.totalMonths || 0}</h3>
            </div>
          </Link>
        </motion.div>

        {/* Total Revenue */}
        <motion.div variants={item} className="glass-card p-8 group overflow-hidden relative">
          <Link to="/brd" className="block relative z-10">
            <div className="flex items-center justify-between mb-6">
              <div className="p-4 bg-purple-50 dark:bg-telus-purple/20 rounded-2xl group-hover:bg-telus-purple group-hover:text-white transition-all duration-500">
                <DollarSign className="h-7 w-7 text-telus-purple group-hover:text-white" />
              </div>
              <div className="text-slate-500 dark:text-slate-500 group-hover:text-telus-purple transition-colors">
                <ArrowRight className="h-6 w-6" />
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Total Billed Volume</p>
              <h3 className="text-4xl font-bold text-slate-900 dark:text-white mt-2">
                ${(stats?.totalRevenue || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </h3>
            </div>
          </Link>
        </motion.div>

        {/* Total Entries */}
        <motion.div variants={item} className="glass-card p-8 group">
          <div className="flex items-center justify-between mb-6">
            <div className="p-4 bg-orange-50 dark:bg-orange-500/10 rounded-2xl group-hover:bg-orange-500 group-hover:text-white transition-all duration-500">
              <FileText className="h-7 w-7 text-orange-500 group-hover:text-white" />
            </div>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Total DBR Entries</p>
            <h3 className="text-4xl font-bold text-slate-900 dark:text-white mt-2">{stats?.totalEntries || 0}</h3>
          </div>
        </motion.div>
      </motion.div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Revenue Trend */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="glass-card p-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-telus-purple/10 dark:bg-telus-purple/20 rounded-lg text-telus-purple">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Revenue Trend</h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.revenueTrend}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4B286D" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#4B286D" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.2} />
                <XAxis 
                  dataKey={(d) => `${d.month} ${d.year}`} 
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fontWeight: 600, fill: '#9ca3af' }}
                />
                <YAxis 
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fontWeight: 600, fill: '#9ca3af' }}
                  tickFormatter={(val) => `$${(val/1000).toFixed(0)}k`}
                />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '12px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                    backgroundColor: 'rgb(31, 41, 55)',
                    color: '#fff'
                  }}
                  itemStyle={{ color: '#fff' }}
                  formatter={(val: number) => [`$${val.toLocaleString()}`, 'Revenue']}
                />
                <Area type="monotone" dataKey="total" stroke="#4B286D" strokeWidth={3} fillOpacity={1} fill="url(#colorTotal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Revenue by Partner */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
          className="glass-card p-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-telus-green/10 dark:bg-telus-green/20 rounded-lg text-telus-green">
              <PieChartIcon className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Revenue by Partner</h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics?.revenueByPartner}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {analytics?.revenueByPartner.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '12px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                    backgroundColor: 'rgb(31, 41, 55)',
                    color: '#fff'
                  }}
                  itemStyle={{ color: '#fff' }}
                  formatter={(val: number) => [`$${val.toLocaleString()}`, 'Revenue']}
                />
                <Legend layout="vertical" align="right" verticalAlign="middle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Top Customers */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="glass-card p-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-orange-50 dark:bg-orange-900/20 rounded-lg text-orange-600">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Top Customers by Revenue</h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.topCustomers} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#374151" opacity={0.2} />
                <XAxis type="number" hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false}
                  tickLine={false}
                  width={150}
                  tick={{ fontSize: 10, fontWeight: 600, fill: '#9ca3af' }}
                />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '12px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                    backgroundColor: 'rgb(31, 41, 55)',
                    color: '#fff'
                  }}
                  itemStyle={{ color: '#fff' }}
                  formatter={(val: number) => [`$${val.toLocaleString()}`, 'Revenue']}
                />
                <Bar dataKey="value" fill="#4B286D" radius={[0, 8, 8, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Service Distribution */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="glass-card p-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-blue-600">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">MRC vs OTC Distribution</h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics?.serviceDistribution}
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {analytics?.serviceDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#4B286D' : '#2B8000'} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '12px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                    backgroundColor: 'rgb(31, 41, 55)',
                    color: '#fff'
                  }}
                  itemStyle={{ color: '#fff' }}
                  formatter={(val: number) => [`$${val.toLocaleString()}`, 'Revenue']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {/* Recent Activity */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="mt-8"
      >
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">Recent DBR Uploads</h3>
          <Link to="/dbr" className="text-sm font-semibold text-telus-purple hover:underline">View all uploads</Link>
        </div>
        
        <div className="glass-card overflow-hidden">
          {stats?.recentUploads && stats.recentUploads.length > 0 ? (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {stats.recentUploads.map((upload, index) => (
                <div key={index} className="px-6 py-5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-200">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-telus-purple font-bold">
                      {upload.partner.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{upload.partner}</p>
                      <p className="text-xs text-gray-500">{upload.month} {upload.year}</p>
                    </div>
                  </div>
                  <Link
                    to="/brd"
                    className="btn-telus text-xs py-1.5 px-4"
                  >
                    Generate BRD
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-800 mb-4">
                <FileSpreadsheet className="h-8 w-8 text-gray-400" />
              </div>
              <p className="text-gray-500 font-medium">No DBR data uploaded yet.</p>
              <Link to="/dbr" className="mt-4 inline-block text-telus-purple font-bold hover:underline">Upload your first DBR</Link>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
