import { useState, useEffect, useMemo, useCallback } from 'react';
import { Download, FileText, ArrowUpRight, ArrowDownRight, Minus, Plus, AlertCircle, Search, Filter } from 'lucide-react';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import toast from 'react-hot-toast';
import { Customer, DBREntry, Partner } from '../types';
import CustomDropdown from '../components/CustomDropdown';

import { fetchMonths, fetchPartners, fetchCustomers } from '../services/apiService';
import { getPreviousMonthYear } from '../utils/dateUtils';
import { fixEncoding } from '../utils/encoding';

export default function BRDPreviewPage() {
  const [months, setMonths] = useState<{partner: string, month: string, year: string}[]>([]);
  const [partner, setPartner] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [entries, setEntries] = useState<DBREntry[]>([]);
  const [previousEntries, setPreviousEntries] = useState<DBREntry[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [showVariance, setShowVariance] = useState(false);
  const [loading, setLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState<'all' | 'unmapped' | 'variance'>('all');
  const [brdSearch, setBrdSearch] = useState('');

  useEffect(() => {
    const loadData = async () => {
      setMonths(await fetchMonths());
      setCustomers(await fetchCustomers());
      setPartners(await fetchPartners());
    };
    loadData();
  }, []);

  useEffect(() => {
    if (partner && month && year) {
      fetchEntries(partner, month, year);
      setSelectedCustomer('');
    }
  }, [partner, month, year]);

  const uniquePartners = Array.from(new Set(months.map(m => m.partner)));
  const uniqueMonths = Array.from(new Set(months.filter(m => m.partner === partner).map(m => m.month)));
  const uniqueYears = Array.from(new Set(months.filter(m => m.partner === partner && m.month === month).map(m => m.year)));

  const fetchEntries = async (p: string, m: string, y: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dbr/${p}/${m}/${y}`);
      if (!res.ok) {
        throw new Error('Failed to fetch entries');
      }
      const data = await res.json();
      setEntries(Array.isArray(data) ? data : []);

      const prev = getPreviousMonthYear(m, y);
      if (prev) {
        try {
          const prevRes = await fetch(`/api/dbr/${p}/${prev.month}/${prev.year}`);
          if (!prevRes.ok) {
            throw new Error('Failed to fetch previous entries');
          }
          const prevData = await prevRes.json();
          setPreviousEntries(Array.isArray(prevData) ? prevData : []);
        } catch (e) {
          setPreviousEntries([]);
        }
      } else {
        setPreviousEntries([]);
      }
    } catch (error) {
      console.error('Failed to fetch entries:', error);
      setEntries([]);
      setPreviousEntries([]);
    } finally {
      setLoading(false);
    }
  };

  const previousEntriesMap = useMemo(() => {
    const map = new Map<string, DBREntry>();
    previousEntries.forEach(p => {
      const key = `${p.customer_name}|${p.part_sku}|${p.description}`;
      map.set(key, p);
    });
    return map;
  }, [previousEntries]);

  const uniqueCustomersInDBR = useMemo(() => {
    return Array.from(new Set(entries.map(e => e.customer_name))) as string[];
  }, [entries]);

  const customerStats = useMemo(() => {
    const stats: Record<string, { hasVariance: boolean, hasUnmapped: boolean }> = {};
    
    uniqueCustomersInDBR.forEach(customerName => {
      const custEntries = entries.filter(e => e.customer_name === customerName);
      
      let variance = false;
      let unmapped = false;
      
      for (const entry of custEntries) {
        if (!unmapped && (!entry.service_level || String(entry.service_level).trim() === '')) {
          unmapped = true;
        }
        
        if (!variance) {
          const lookupKey = `${entry.customer_name}|${entry.part_sku}|${entry.description}`;
          const prevEntry = previousEntriesMap.get(lookupKey);
          if (!prevEntry || entry.telus_total !== prevEntry.telus_total) {
            variance = true;
          }
        }
        
        if (unmapped && variance) break;
      }
      
      stats[customerName] = { hasVariance: variance, hasUnmapped: unmapped };
    });
    
    return stats;
  }, [entries, uniqueCustomersInDBR, previousEntriesMap]);

  const hasVariance = useCallback((customerName: string) => customerStats[customerName]?.hasVariance ?? false, [customerStats]);
  const hasUnmapped = useCallback((customerName: string) => customerStats[customerName]?.hasUnmapped ?? false, [customerStats]);

  const normalize = (s?: any) => {
    if (!s) return '';
    // Replace & with 'and', then remove all non-alphanumeric characters
    return String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  };

  const getMatchedCustomer = (customerName: string, currentEntries: DBREntry[]) => {
    const customerEntries = currentEntries.filter(e => e.customer_name === customerName);
    const dbrLegalName = customerEntries[0]?.legal_name;

    return customers.find(c => {
      const dbName = String(c.legal_name || '').trim().toLowerCase();
      const dbCfn = String(c.cfn || '').trim().toLowerCase();
      const searchName = String(customerName || '').trim().toLowerCase();
      const searchLegalName = String(dbrLegalName || '').trim().toLowerCase();
      
      // 1. Exact match
      if (dbName === searchName || dbCfn === searchName) return true;
      if (searchLegalName && (dbName === searchLegalName || dbCfn === searchLegalName)) return true;

      // 2. Normalized match (ignores spaces, punctuation, and treats & as 'and')
      const normDbName = normalize(dbName);
      const normSearchName = normalize(searchName);
      const normSearchLegalName = normalize(searchLegalName);

      if (normDbName && normSearchName && normDbName === normSearchName) return true;
      if (normDbName && normSearchLegalName && normDbName === normSearchLegalName) return true;

      // 3. Partial match (one string contains the other, useful for "Ltd" vs "Unlimited" differences)
      if (normDbName.length > 10 && normSearchName.length > 10) {
        if (normDbName.includes(normSearchName) || normSearchName.includes(normDbName)) return true;
      }
      if (normDbName.length > 10 && normSearchLegalName.length > 10) {
        if (normDbName.includes(normSearchLegalName) || normSearchLegalName.includes(normDbName)) return true;
      }

      return false;
    });
  };

  const filteredCustomers = useMemo(() => {
    return uniqueCustomersInDBR.filter(c => {
      const matchedCustomer = getMatchedCustomer(c, entries);
      const displayName = matchedCustomer?.legal_name || c;
      
      // Search filter
      const matchesSearch = displayName.toLowerCase().includes(customerSearch.toLowerCase()) || 
                            c.toLowerCase().includes(customerSearch.toLowerCase());
      if (!matchesSearch) return false;

      // Type filter
      if (customerFilter === 'unmapped' && !hasUnmapped(c)) return false;
      if (customerFilter === 'variance' && !hasVariance(c)) return false;

      return true;
    });
  }, [uniqueCustomersInDBR, customerSearch, customerFilter, entries, customers, hasUnmapped, hasVariance]);

  const generateBRDData = (customerName: string, customerEntries: DBREntry[], allEntries: DBREntry[], partnerName: string, month: string, year: string) => {
    const customer = getMatchedCustomer(customerName, allEntries);
    const partner = partners.find(p => p.name.toLowerCase() === partnerName.toLowerCase());

    const wsData: any[][] = [
      ['', `${month} ${year}`],
      [],
      ['Invoice Description', `Partner Hub Services - ${month} ${year}`],
      ['CFN', customer?.cfn ? Math.floor(Number(customer.cfn) || 0).toString() : ''],
      ['Legal Name', customer?.legal_name || customerName],
      ['Address', customer?.address || ''],
      ['Postal Code', customer?.postal_code || ''],
      ['Country', customer?.country || ''],
      ['Email', customer?.email || ''],
      ['Hardcopy', customer?.hardcopy || ''],
      [],
      ['Billing Details'],
      ['Service level', 'Line item Description', 'TELUS UNIT PRICE', 'Total', 'WBS code', 'MAT', 'CAR']
    ];

    let grandTotal = 0;
    let previousServiceLevel = '';

    // Sort entries by service level to group them together (case-insensitive)
    const sortedEntries = [...customerEntries].sort((a, b) => 
      String(a.service_level || '').toLowerCase().localeCompare(String(b.service_level || '').toLowerCase())
    );

    sortedEntries.forEach(entry => {
      const displayServiceLevel = String(entry.service_level || '').toLowerCase() === String(previousServiceLevel || '').toLowerCase() ? '' : entry.service_level;

      // Find the service in the partner's service list to determine cost type
      // Priority 1: Match DBR Part/SKU against Partner SKU
      // Priority 2: Match DBR Part/SKU against Partner Service Name
      // Priority 3: Match DBR Line Item Description against Partner SKU/Name
      const partnerService = partner?.services?.find(s => {
        const dbrSku = normalize(entry.part_sku);
        const partnerSku = normalize(s.sku);
        const partnerName = normalize(s.line_item_description || s.service_name || '');
        
        return dbrSku && (dbrSku === partnerSku || dbrSku === partnerName);
      }) || partner?.services?.find(s => {
        const dbrLineDesc = normalize(entry.line_item_description);
        const partnerSku = normalize(s.sku);
        const partnerName = normalize(s.line_item_description || s.service_name || '');
        
        return dbrLineDesc && (dbrLineDesc === partnerSku || dbrLineDesc === partnerName);
      });

      const costType = (partnerService?.cost_type || 'MRC').toUpperCase();
      const lineItemDescription = entry.line_item_description || (partnerService ? partnerService.line_item_description : '');
      
      let matCode = entry.mat;
      let wbsCode = entry.wbs_code;

      if (partner) {
        matCode = costType === 'OTC' ? partner.mat_code_otc : partner.mat_code_mrc;
      }

      if (customer) {
        wbsCode = costType === 'OTC' ? (customer.wbs_otc || '') : (customer.wbs || '');
      }

      const q2 = entry.qty_2;
      const tup = entry.telus_unit_price;
      const total = q2 * tup;

      wsData.push([
        displayServiceLevel,
        lineItemDescription,
        tup,
        total,
        wbsCode,
        matCode,
        entry.car
      ]);
      
      previousServiceLevel = entry.service_level;
      grandTotal += total;
    });

    wsData.push([]);
    wsData.push(['', '', 'Grand Total', grandTotal, '', '', '']);

    return wsData;
  };

  const downloadBRD = async (customerName: string) => {
    const loadingToast = toast.loading(`Generating BRD for ${customerName}...`);
    try {
      const buffer = await generateBRDWorkbook(customerName, entries, partner, month, year);
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, `BRD_${customerName}_${partner}_${month}_${year}.xlsx`);
      toast.success(`Successfully downloaded BRD for ${customerName}`, { id: loadingToast });
    } catch (error) {
      console.error('Download error:', error);
      toast.error(`Failed to download BRD for ${customerName}`, { id: loadingToast });
    }
  };

  const generateBRDWorkbook = async (customerName: string, currentEntries: DBREntry[], partnerName: string, month: string, year: string) => {
    const customerEntries = currentEntries.filter(e => e.customer_name === customerName);
    const wsData = generateBRDData(customerName, customerEntries, currentEntries, partnerName, month, year);
    
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('BRD');

    // Add data to worksheet
    wsData.forEach((row) => {
      worksheet.addRow(row);
    });

    // Column widths
    worksheet.columns = [
      { width: 25 }, // A
      { width: 35 }, // B
      { width: 20 }, // C
      { width: 15 }, // D
      { width: 15 }, // E
      { width: 15 }, // F
      { width: 15 }  // G
    ];

    // Row 1: Month Year
    worksheet.getCell('B1').font = { bold: true, size: 14 };

    // Rows 3 to 10: Customer Info Table
    for (let i = 3; i <= 10; i++) {
      const labelCell = worksheet.getCell(`A${i}`);
      const valueCell = worksheet.getCell(`B${i}`);
      
      // Merge B to G for value
      worksheet.mergeCells(`B${i}:G${i}`);

      // Borders
      const borderStyle: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };

      labelCell.border = borderStyle;
      valueCell.border = borderStyle;

      // Shaded background for label
      labelCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF2F2F2' }
      };
      labelCell.font = { bold: true };
    }

    // Row 12: Billing Details
    worksheet.getCell('A12').font = { bold: true, size: 12 };

    // Row 13: Service Level Header
    const headerRow = worksheet.getRow(13);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD9D9D9' }
    };
    for (let i = 1; i <= 7; i++) {
      headerRow.getCell(i).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    }

    // Data Rows (14 to end - 2)
    const totalRows = wsData.length;
    for (let i = 14; i <= totalRows - 2; i++) {
      const row = worksheet.getRow(i);
      for (let j = 1; j <= 7; j++) {
        row.getCell(j).border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
      // Format currency
      row.getCell(3).numFmt = '"$"#,##0.00';
      row.getCell(4).numFmt = '"$"#,##0.00';
    }

    // Grand Total Row (last row)
    const grandTotalRow = worksheet.getRow(totalRows);
    grandTotalRow.font = { bold: true };
    grandTotalRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF2F2F2' }
    };
    for (let j = 1; j <= 7; j++) {
      grandTotalRow.getCell(j).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    }
    grandTotalRow.getCell(4).numFmt = '"$"#,##0.00';

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  };

  const downloadAllBRDs = async () => {
    if (!month || !year) return;

    const loadingToast = toast.loading(`Generating BRDs for ${month} ${year}...`);
    try {
      const zip = new JSZip();
      const partnersForMonth = months.filter(m => m.month === month && m.year === year);
      
      // Create folders for each partner
      for (const pInfo of partnersForMonth) {
        const res = await fetch(`/api/dbr/${pInfo.partner}/${pInfo.month}/${pInfo.year}`);
        if (!res.ok) {
          throw new Error(`Failed to fetch entries for ${pInfo.partner}`);
        }
        const data = await res.json();
        const partnerEntries = Array.isArray(data) ? data : [];
        const uniqueCustomers = Array.from(new Set(partnerEntries.map((e: any) => e.customer_name))) as string[];
        
        const partnerFolder = zip.folder(pInfo.partner);
        
        for (const customerName of uniqueCustomers) {
          const buffer = await generateBRDWorkbook(customerName, partnerEntries, pInfo.partner, pInfo.month, pInfo.year);
          partnerFolder?.file(`BRD_${customerName}_${pInfo.partner}_${pInfo.month}_${pInfo.year}.xlsx`, buffer);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `BRDs_${month}_${year}.zip`);
      toast.success(`Successfully downloaded all BRDs for ${month} ${year}`, { id: loadingToast });
    } catch (error) {
      console.error('Download all error:', error);
      toast.error('Failed to download BRDs', { id: loadingToast });
    }
  };

  const customerEntries = entries.filter(e => {
    if (e.customer_name !== selectedCustomer) return false;
    if (!brdSearch) return true;
    const searchLower = brdSearch.toLowerCase();
    return (
      e.service_level?.toLowerCase().includes(searchLower) ||
      e.line_item_description?.toLowerCase().includes(searchLower) ||
      e.part_sku?.toLowerCase().includes(searchLower) ||
      e.wbs_code?.toLowerCase().includes(searchLower) ||
      e.mat?.toLowerCase().includes(searchLower) ||
      e.car?.toLowerCase().includes(searchLower)
    );
  });

  const previewData = selectedCustomer ? generateBRDData(selectedCustomer, customerEntries, entries, partner, month, year) : null;

  const sortedEntries = [...customerEntries].sort((a, b) => 
    String(a.service_level || '').toLowerCase().localeCompare(String(b.service_level || '').toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="glass-card p-8">
        <div className="md:grid md:grid-cols-3 md:gap-8">
          <div className="md:col-span-1">
            <h3 className="text-2xl font-bold text-telus-purple">BRD Generation</h3>
            <p className="mt-2 text-sm text-gray-500">
              Select a period and customer to generate and preview Billing Requirements Documents.
            </p>
          </div>
          <div className="mt-5 md:mt-0 md:col-span-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Partner</label>
                <CustomDropdown
                  options={uniquePartners.map(p => ({ value: p, label: p }))}
                  value={partner}
                  onChange={(val) => {
                    setPartner(val);
                    setMonth('');
                    setYear('');
                    setSelectedCustomer('');
                  }}
                  placeholder="Select Partner"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Month</label>
                <CustomDropdown
                  options={uniqueMonths.map(m => ({ value: m, label: m }))}
                  value={month}
                  onChange={(val) => {
                    setMonth(val);
                    setYear('');
                    setSelectedCustomer('');
                  }}
                  disabled={!partner}
                  placeholder="Select Month"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Year</label>
                <CustomDropdown
                  options={uniqueYears.map(y => ({ value: y, label: y }))}
                  value={year}
                  onChange={(val) => {
                    setYear(val);
                    setSelectedCustomer('');
                  }}
                  disabled={!month}
                  placeholder="Select Year"
                />
              </div>
            </div>
          </div>
        </div>
        
        {entries.length > 0 && (
          <div className="mt-8 flex justify-between items-center">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setShowVariance(!showVariance)}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-bold transition-all duration-200 ${showVariance ? 'bg-telus-purple text-white shadow-lg shadow-telus-purple/20' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                >
                  <AlertCircle className="w-4 h-4" />
                  <span>{showVariance ? 'Variance Analysis: ON' : 'Show Variance Analysis'}</span>
                </button>
                {showVariance && (
                  <div className="flex items-center space-x-4 text-[10px] font-bold uppercase tracking-widest text-gray-400 ml-4">
                    <span className="flex items-center gap-1.5"><Plus className="w-3 h-3 text-telus-green" /> New</span>
                    <span className="flex items-center gap-1.5"><ArrowUpRight className="w-3 h-3 text-yellow-600" /> Increase</span>
                    <span className="flex items-center gap-1.5"><ArrowDownRight className="w-3 h-3 text-red-500" /> Decrease</span>
                  </div>
                )}
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={downloadAllBRDs}
                  className="btn-telus-outline"
                >
                  <Download className="w-4 h-4" />
                  Download All BRDs for {month} {year}
                </button>
              </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="lg:w-1/4 glass-card overflow-hidden flex flex-col min-h-[600px]">
            <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
              <div className="skeleton h-4 w-24 rounded-md mb-2"></div>
              <div className="skeleton h-3 w-16 rounded-md"></div>
            </div>
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => (
                <div key={i} className="skeleton h-12 w-full rounded-xl"></div>
              ))}
            </div>
          </div>
          <div className="lg:w-3/4 glass-card overflow-hidden min-h-[600px]">
            <div className="px-8 py-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
              <div>
                <div className="skeleton h-6 w-64 rounded-md mb-2"></div>
                <div className="skeleton h-4 w-32 rounded-md"></div>
              </div>
              <div className="skeleton h-10 w-32 rounded-xl"></div>
            </div>
            <div className="p-8">
              <div className="grid grid-cols-2 gap-8 mb-8">
                <div className="space-y-4">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="flex gap-4">
                      <div className="skeleton h-4 w-24 rounded-md"></div>
                      <div className="skeleton h-4 w-48 rounded-md"></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="skeleton h-10 w-full rounded-t-xl mb-1"></div>
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="skeleton h-12 w-full mb-1"></div>
              ))}
              <div className="skeleton h-12 w-full rounded-b-xl mt-4"></div>
            </div>
          </div>
        </div>
      ) : entries.length > 0 ? (
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Customer List Sidebar */}
          <div className="lg:w-1/4 glass-card overflow-hidden flex flex-col max-h-[800px]">
            <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 uppercase tracking-widest">Customers</h3>
                <p className="text-xs text-gray-500 mt-1">{filteredCustomers.length} of {uniqueCustomersInDBR.length} total</p>
              </div>
              
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search customers..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:ring-2 focus:ring-telus-purple focus:border-transparent bg-white dark:bg-gray-900"
                />
              </div>

              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <CustomDropdown
                  options={[
                    { value: 'all', label: 'All Customers' },
                    { value: 'unmapped', label: 'Has Unmapped Entries' },
                    { value: 'variance', label: 'Has Variance' }
                  ]}
                  value={customerFilter}
                  onChange={(val) => setCustomerFilter(val as any)}
                  placeholder="All Customers"
                />
              </div>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {filteredCustomers.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm">
                  No customers match your search.
                </div>
              ) : (
                filteredCustomers.map((c, i) => {
                  const matchedCustomer = getMatchedCustomer(c, entries);
                  const displayName = matchedCustomer?.legal_name || c;
                  
                  const unmapped = hasUnmapped(c);
                  const variance = hasVariance(c);

                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedCustomer(c)}
                      className={`w-full text-left px-4 py-3 rounded-xl text-sm transition-all duration-200 ${
                        selectedCustomer === c 
                          ? 'bg-telus-purple text-white shadow-md shadow-telus-purple/20' 
                          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="truncate font-bold flex-1">{displayName}</div>
                        <div className="flex space-x-1 ml-2">
                          {unmapped && (
                            <span className="w-2 h-2 rounded-full bg-red-500" title="Has unmapped entries"></span>
                          )}
                          {variance && (
                            <span className="w-2 h-2 rounded-full bg-yellow-500" title="Has variance from previous month"></span>
                          )}
                        </div>
                      </div>
                      {displayName !== c && (
                        <div className="truncate text-xs opacity-70 mt-0.5" title={`DBR Name: ${c}`}>
                          DBR: {c}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* BRD Preview Area */}
          <div className="lg:w-3/4">
            {selectedCustomer && previewData ? (
              <div className="glass-card overflow-hidden">
                <div className="px-8 py-6 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50/50 dark:bg-gray-800/50">
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                      BRD Preview: {selectedCustomer}
                    </h3>
                    <p className="text-xs font-medium text-telus-purple uppercase tracking-widest mt-1">
                      {partner} &bull; {month} {year}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search entries..."
                        value={brdSearch}
                        onChange={(e) => setBrdSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:ring-2 focus:ring-telus-purple focus:border-transparent bg-white dark:bg-gray-900"
                      />
                    </div>
                    <button
                      onClick={() => downloadBRD(selectedCustomer)}
                      className="w-full sm:w-auto px-6 py-2.5 bg-telus-green hover:bg-green-600 text-white font-bold rounded-xl shadow-md shadow-telus-green/20 transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      Download Excel
                    </button>
                  </div>
                </div>
                <div className="p-8 overflow-x-auto max-h-[700px]">
                  <table className="min-w-full border-collapse rounded-xl overflow-hidden shadow-sm border border-gray-200">
                    <tbody className="bg-white dark:bg-gray-800">
                      {previewData.map((row, rowIndex) => {
                        // Header section (Month Year)
                        if (rowIndex === 0) {
                          return (
                            <tr key={rowIndex} className="bg-telus-purple text-white">
                              <td className="px-6 py-4"></td>
                              <td colSpan={6} className="px-6 py-4 font-bold text-2xl tracking-tight">{row[1]}</td>
                            </tr>
                          );
                        }
                        
                        // Empty rows
                        if (rowIndex === 1 || rowIndex === 10) {
                          return <tr key={rowIndex}><td colSpan={7} className="h-6 bg-gray-50 dark:bg-gray-800/50"></td></tr>;
                        }

                        // Customer Info Table (rows 2 to 9)
                        if (rowIndex >= 2 && rowIndex <= 9) {
                          return (
                            <tr key={rowIndex}>
                              <td className="px-6 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider bg-gray-50 dark:bg-gray-800/50 border-b border-r border-gray-200 dark:border-gray-700 w-64">
                                {row[0]}
                              </td>
                              <td colSpan={6} className="px-6 py-3 text-sm text-gray-700 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700 font-medium">
                                {row[1]}
                              </td>
                            </tr>
                          );
                        }

                        // Billing Details Header
                        if (rowIndex === 11) {
                          return (
                            <tr key={rowIndex}>
                              <td colSpan={7} className="px-6 py-6 text-xl font-bold text-telus-purple bg-white dark:bg-gray-800">
                                {row[0]}
                              </td>
                            </tr>
                          );
                        }

                        // Service Level Header Row
                        if (rowIndex === 12) {
                          return (
                            <tr key={rowIndex} className="bg-gray-100 dark:bg-gray-800 sticky top-0 z-10 shadow-sm">
                              {row.map((cell, cellIndex) => (
                                <td key={cellIndex} className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider border-b border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          );
                        }

                        // Data Rows
                        if (rowIndex > 12 && rowIndex < previewData.length - 2) {
                          const entryIndex = rowIndex - 13;
                          const entry = sortedEntries[entryIndex];
                          
                          if (!entry) return null;

                          const lookupKey = `${entry.customer_name}|${entry.part_sku}|${entry.description}`;
                          const prevEntry = previousEntriesMap.get(lookupKey);

                          let varianceClass = "";
                          let varianceIcon = null;

                          if (showVariance) {
                            if (!prevEntry) {
                              varianceClass = "bg-telus-green/5";
                              varianceIcon = <Plus className="w-3 h-3 text-telus-green inline mr-1" />;
                            } else if (entry.telus_total > prevEntry.telus_total) {
                              varianceClass = "bg-yellow-50";
                              varianceIcon = <ArrowUpRight className="w-3 h-3 text-yellow-600 inline mr-1" />;
                            } else if (entry.telus_total < prevEntry.telus_total) {
                              varianceClass = "bg-red-50";
                              varianceIcon = <ArrowDownRight className="w-3 h-3 text-red-500 inline mr-1" />;
                            }
                          }

                          return (
                            <tr key={rowIndex} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors ${varianceClass}`}>
                              {row.map((cell, cellIndex) => (
                                <td key={cellIndex} className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
                                  {cellIndex === 3 && varianceIcon}
                                  {cellIndex === 2 || cellIndex === 3 ? 
                                    (typeof cell === 'number' ? `$${(cell as number).toFixed(2)}` : cell) 
                                    : (typeof cell === 'string' ? fixEncoding(cell) : cell)}
                                </td>
                              ))}
                            </tr>
                          );
                        }

                        // Grand Total Row
                        if (rowIndex === previewData.length - 1) {
                          return (
                            <tr key={rowIndex} className="bg-telus-green/10">
                              {row.map((cell, cellIndex) => (
                                <td key={cellIndex} className={`px-6 py-5 text-sm ${cellIndex === 2 ? 'font-bold text-right text-telus-purple' : ''} ${cellIndex === 3 ? 'font-bold text-xl text-telus-purple' : ''}`}>
                                  {cellIndex === 3 && typeof cell === 'number' ? `$${(cell as number).toFixed(2)}` : cell}
                                </td>
                              ))}
                            </tr>
                          );
                        }

                        // Empty row before grand total
                        if (rowIndex === previewData.length - 2) {
                          return <tr key={rowIndex}><td colSpan={7} className="h-6 bg-gray-50 dark:bg-gray-800/50"></td></tr>;
                        }

                        return null;
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="glass-card p-12 flex flex-col items-center justify-center text-center h-full min-h-[400px]">
                <div className="w-16 h-16 bg-telus-purple/10 rounded-full flex items-center justify-center mb-4">
                  <FileText className="w-8 h-8 text-telus-purple" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Select a Customer</h3>
                <p className="text-gray-500 max-w-sm">
                  Choose a customer from the list on the left to preview their Billing Requirements Document.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : partner && month && year ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-4">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">No Data Found</h3>
          <p className="text-gray-500 max-w-sm">
            There are no DBR entries for {partner} in {month} {year}. Please upload data on the DBR Upload page first.
          </p>
        </div>
      ) : null}
    </div>
  );
}
