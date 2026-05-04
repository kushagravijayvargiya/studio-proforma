import React, { useState, useEffect, useMemo } from 'react';
import { Customer, Partner, PartnerService } from '../types';
import { Search, Building2, Users, Settings2, ShieldCheck, AlertCircle } from 'lucide-react';

export default function MappingPage() {
  const [activeTab, setActiveTab] = useState<'customers' | 'partners' | 'services'>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [custRes, partRes] = await Promise.all([
        fetch('/api/customers'),
        fetch('/api/partners')
      ]);
      setCustomers(await custRes.json());
      setPartners(await partRes.json());
    } catch (err) {
      console.error('Failed to fetch mapping data', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return customers.filter(c => 
      c.legal_name?.toLowerCase().includes(search) ||
      c.cfn?.toLowerCase().includes(search) ||
      c.wbs?.toLowerCase().includes(search) ||
      c.wbs_otc?.toLowerCase().includes(search)
    );
  }, [customers, searchTerm]);

  const filteredPartners = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return partners.filter(p => 
      p.name?.toLowerCase().includes(search) ||
      p.mat_code_otc?.toLowerCase().includes(search) ||
      p.mat_code_mrc?.toLowerCase().includes(search)
    );
  }, [partners, searchTerm]);

  const allServices = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return partners.flatMap(p => 
      (p.services || []).map(s => ({ ...s, partnerName: p.name }))
    ).filter(s => 
      (s.service_name?.toLowerCase() || '').includes(search) ||
      s.sku?.toLowerCase().includes(search) ||
      s.partnerName.toLowerCase().includes(search)
    );
  }, [partners, searchTerm]);

  if (loading) return <div className="p-8 text-center text-gray-500">Loading mapping data...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-telus-purple">WBS & MAT Mapping</h1>
          <p className="text-sm text-gray-500 font-medium">Centralized management of billing codes and service classifications</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search mappings..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-2xl w-fit">
        <button
          onClick={() => setActiveTab('customers')}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'customers' ? 'bg-white dark:bg-gray-700 text-telus-purple dark:text-[#f6f2f2] shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:text-[#f6f2f2] dark:hover:text-white'}`}
        >
          <Users className="w-4 h-4" />
          Customer WBS
        </button>
        <button
          onClick={() => setActiveTab('partners')}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'partners' ? 'bg-white dark:bg-gray-700 text-telus-purple dark:text-[#eae5ef] shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:text-[#eae5ef] dark:hover:text-white'}`}
        >
          <Building2 className="w-4 h-4" />
          Partner MAT
        </button>
        <button
          onClick={() => setActiveTab('services')}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'services' ? 'bg-white dark:bg-gray-700 text-telus-purple dark:text-[#eae5ef] shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:text-[#eae5ef] dark:hover:text-white'}`}
        >
          <Settings2 className="w-4 h-4" />
          Service Types
        </button>
      </div>

      <div className="glass-card overflow-hidden">
        {activeTab === 'customers' && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
              <thead className="bg-gray-50/50 dark:bg-gray-800/50">
                <tr>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Customer</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">CFN</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">WBS (MRC)</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">WBS (OTC)</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {filteredCustomers.map(c => (
                  <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{c.legal_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-300">{c.cfn}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-300">{c.wbs || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-300">{c.wbs_otc || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {c.wbs && c.wbs_otc ? (
                        <span className="inline-flex items-center gap-1 text-telus-green dark:text-emerald-400 text-[10px] font-bold uppercase">
                          <ShieldCheck className="w-3 h-3" /> Complete
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase">
                          <AlertCircle className="w-3 h-3" /> Missing Codes
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'partners' && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
              <thead className="bg-gray-50/50 dark:bg-gray-800/50">
                <tr>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Partner</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">MAT (MRC)</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">MAT (OTC)</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Services</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {filteredPartners.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{p.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-300">{p.mat_code_mrc || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-300">{p.mat_code_otc || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-300">{p.services?.length || 0} items</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {p.mat_code_mrc && p.mat_code_otc ? (
                        <span className="inline-flex items-center gap-1 text-telus-green dark:text-emerald-400 text-[10px] font-bold uppercase">
                          <ShieldCheck className="w-3 h-3" /> Complete
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase">
                          <AlertCircle className="w-3 h-3" /> Missing Codes
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'services' && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
              <thead className="bg-gray-50/50 dark:bg-gray-800/50">
                <tr>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Partner</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">SKU / Part #</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Line item Description</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Cost Type</th>
                  <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-500 dark:text-gray-300 uppercase tracking-widest">Mapping Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {allServices.map((s, idx) => (
                  <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{s.partnerName}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-600 dark:text-gray-300">{s.sku || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 dark:text-gray-200">{s.service_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider ${s.cost_type === 'MRC' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300' : 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300'}`}>
                        {s.cost_type}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-600 dark:text-gray-300 italic">
                      Uses {s.cost_type} MAT & WBS
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-telus-purple/5 dark:bg-telus-purple/10 rounded-2xl p-6 border border-telus-purple/10">
        <div className="flex gap-4">
          <div className="p-3 bg-white dark:bg-gray-800 rounded-xl shadow-sm h-fit">
            <Settings2 className="w-6 h-6 text-telus-purple" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">How Mapping Works</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              When a DBR file is uploaded, the system automatically classifies each entry as <strong>MRC</strong> (Monthly Recurring) or <strong>OTC</strong> (One-Time Charge) based on the Service Mapping. 
              If the WBS or MAT codes are missing in the source file, the system will auto-fill them using the rules defined above.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              <li className="flex items-center gap-2 text-xs font-medium text-gray-500">
                <div className="w-1.5 h-1.5 rounded-full bg-telus-purple" />
                MRC items use Customer WBS and Partner MAT (MRC)
              </li>
              <li className="flex items-center gap-2 text-xs font-medium text-gray-500">
                <div className="w-1.5 h-1.5 rounded-full bg-telus-purple" />
                OTC items use Customer WBS OTC and Partner MAT (OTC)
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
