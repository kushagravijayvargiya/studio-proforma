/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Users, FileSpreadsheet, FileText, LayoutDashboard, Building2, Menu, X, ChevronLeft, ChevronRight, Moon, Sun, Settings2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Toaster } from 'react-hot-toast';
import { useState, useEffect } from 'react';
import DashboardPage from './pages/DashboardPage';
import CustomersPage from './pages/CustomersPage';
import DBRUploadPage from './pages/DBRUploadPage';
import BRDPreviewPage from './pages/BRDPreviewPage';
import PartnersPage from './pages/PartnersPage';
import MappingPage from './pages/MappingPage';
import ChatWidget from './components/ChatWidget';

function AnimatedRoutes() {
  const location = useLocation();
  
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.2 }}
        className="flex-1"
      >
        <Routes location={location}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/partners" element={<PartnersPage />} />
          <Route path="/mapping" element={<MappingPage />} />
          <Route path="/dbr" element={<DBRUploadPage />} />
          <Route path="/brd" element={<BRDPreviewPage />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function Sidebar({ isDesktopCollapsed, setIsDesktopCollapsed }: { isDesktopCollapsed: boolean, setIsDesktopCollapsed: (val: boolean) => void }) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' || 
        (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const navItems = [
    { to: "/", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/customers", icon: Users, label: "Customers" },
    { to: "/partners", icon: Building2, label: "Partners" },
    { to: "/mapping", icon: Settings2, label: "Mapping" },
    { to: "/dbr", icon: FileSpreadsheet, label: "DBR Upload" },
    { to: "/brd", icon: FileText, label: "BRD Preview" },
  ];

  return (
    <>
      {/* Mobile Menu Toggle */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="md:hidden fixed top-4 right-4 z-50 p-2 bg-white dark:bg-gray-800 rounded-lg shadow-md text-telus-purple"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: isDesktopCollapsed ? 90 : 280 }}
        transition={{ type: "spring", stiffness: 300, damping: 35 }}
        className={`fixed inset-y-4 left-4 z-40 bg-white/80 dark:bg-telus-card-dark/80 backdrop-blur-xl border border-white/40 dark:border-white/5 shadow-2xl shadow-black/5 dark:shadow-black/20 rounded-[2.5rem] transform md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-[calc(100%+2rem)]'} flex flex-col transition-colors duration-500`}
      >
        <div className={`p-6 flex items-center justify-between ${isDesktopCollapsed ? 'flex-col gap-6 px-0' : ''}`}>
          <AnimatePresence mode="wait">
            {!isDesktopCollapsed ? (
              <motion.div 
                key="full-logo"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="flex items-center gap-3 overflow-hidden whitespace-nowrap"
              >
                <div className="w-10 h-10 bg-telus-purple rounded-2xl flex items-center justify-center shadow-lg shadow-telus-purple/20">
                  <span className="text-white font-bold text-[10px]">TELUS</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tracking-tight leading-none">ProformaFlo</span>
                  <span className="text-[10px] font-bold text-telus-green tracking-widest uppercase mt-1">Enterprise</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="collapsed-logo"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="w-12 h-12 bg-telus-purple rounded-2xl flex items-center justify-center shadow-lg shadow-telus-purple/20"
              >
                <span className="text-white font-bold text-[10px]">TELUS</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button 
            onClick={() => setIsDesktopCollapsed(!isDesktopCollapsed)}
            className="p-2 text-slate-400 hover:text-telus-purple dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition-all duration-300"
            title={isDesktopCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isDesktopCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-2 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setIsOpen(false)}
                className={`group relative flex items-center gap-4 px-4 py-4 rounded-2xl text-sm font-semibold transition-all duration-300 ${
                  isActive 
                    ? 'bg-telus-purple text-white shadow-lg shadow-telus-purple/25' 
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5 hover:text-telus-purple dark:hover:text-white'
                } ${isDesktopCollapsed ? 'justify-center px-0' : ''}`}
                title={isDesktopCollapsed ? item.label : undefined}
              >
                <item.icon className={`w-5 h-5 flex-shrink-0 transition-transform duration-300 group-hover:scale-110 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-400 group-hover:text-telus-purple dark:group-hover:text-white'}`} />
                <AnimatePresence>
                  {!isDesktopCollapsed && (
                    <motion.span
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      className="whitespace-nowrap overflow-hidden"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
                {isActive && !isDesktopCollapsed && (
                  <motion.div 
                    layoutId="active-nav"
                    className="absolute right-2 w-1.5 h-1.5 bg-white rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className={`p-4 border-t border-gray-100 dark:border-gray-800 ${isDesktopCollapsed ? 'flex justify-center' : ''}`}>
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5 hover:text-telus-purple dark:hover:text-white transition-all duration-300 w-full ${isDesktopCollapsed ? 'justify-center px-0' : ''}`}
            title={isDesktopCollapsed ? (isDarkMode ? "Light Mode" : "Dark Mode") : undefined}
          >
            {isDarkMode ? <Sun className="w-5 h-5 flex-shrink-0" /> : <Moon className="w-5 h-5 flex-shrink-0" />}
            <AnimatePresence>
              {!isDesktopCollapsed && (
                <motion.span
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="whitespace-nowrap overflow-hidden"
                >
                  {isDarkMode ? 'Light Mode' : 'Dark Mode'}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </motion.aside>

      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/20 z-30 md:hidden backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  );
}

export default function App() {
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false);

  return (
    <Router>
      <div className="min-h-screen bg-telus-bg dark:bg-gray-950 flex font-sans transition-colors duration-300">
        <Toaster 
          position="bottom-right"
          toastOptions={{
            style: {
              borderRadius: '12px',
              background: '#333',
              color: '#fff',
            },
            success: {
              style: {
                background: '#2B8000',
              },
            },
          }}
        />
        
        <Sidebar isDesktopCollapsed={isDesktopCollapsed} setIsDesktopCollapsed={setIsDesktopCollapsed} />
        
        <motion.main 
          initial={false}
          animate={{ marginLeft: isDesktopCollapsed ? 110 : 310 }}
          transition={{ type: "spring", stiffness: 300, damping: 35 }}
          className="flex-1 min-w-0 flex flex-col"
        >
          <div className="max-w-[1800px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 flex flex-col">
            <AnimatedRoutes />
          </div>
        </motion.main>
        
        {/* Floating AI Assistant */}
        <ChatWidget />
      </div>
    </Router>
  );
}
