import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Upload, FileSpreadsheet, Trash2, Edit2, Save, X, Lock, Unlock, Sparkles, Loader2, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useDropzone } from 'react-dropzone';
import toast from 'react-hot-toast';
import JSZip from 'jszip';
import CustomDropdown from '../components/CustomDropdown';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  createColumnHelper,
  SortingState,
} from '@tanstack/react-table';
import { DBREntry, Partner } from '../types';
import { suggestMapping } from '../services/aiService';

import { fetchMonths, fetchPartners } from '../services/apiService';
import { getPreviousMonthYear } from '../utils/dateUtils';
import { fixEncoding } from '../utils/encoding';

export default function DBRUploadPage() {
  const [partner, setPartner] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [entries, setEntries] = useState<DBREntry[]>([]);
  const [previousEntries, setPreviousEntries] = useState<DBREntry[]>([]);
  const [months, setMonths] = useState<{partner: string, month: string, year: string, is_locked: number}[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<DBREntry>>({});
  const [activeColumns, setActiveColumns] = useState<{key: string, label: string}[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loadingAI, setLoadingAI] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [mappingResults, setMappingResults] = useState<Record<string, 'processing' | 'success' | 'failure'>>({});
  const [confirmDelete, setConfirmDelete] = useState<{p: string, m: string, y: string} | null>(null);

  const filteredEntries = useMemo(() => {
    const search = searchTerm.toLowerCase();
    if (!search) return entries;
    return entries.filter(e => 
      e.customer_name?.toLowerCase().includes(search) ||
      e.description?.toLowerCase().includes(search) ||
      e.fg_sow_po?.toLowerCase().includes(search) ||
      e.invoice_number?.toLowerCase().includes(search)
    );
  }, [entries, searchTerm]);

  const previousEntriesMap = useMemo(() => {
    const map = new Map<string, DBREntry>();
    previousEntries.forEach(p => {
      const key = `${p.fg_sow_po}|${p.customer_name}|${p.description}|${p.part_sku}`;
      map.set(key, p);
    });
    return map;
  }, [previousEntries]);

  const groupedMonths = useMemo(() => {
    const grouped: Record<string, Record<string, typeof months>> = {};
    months.forEach(m => {
      if (!grouped[m.partner]) grouped[m.partner] = {};
      if (!grouped[m.partner][m.year]) grouped[m.partner][m.year] = [];
      grouped[m.partner][m.year].push(m);
    });
    
    const sortedGrouped: { partner: string, years: { year: string, months: typeof months }[] }[] = [];
    
    Object.keys(grouped).sort().forEach(partner => {
      const years = Object.keys(grouped[partner])
        .sort((a, b) => parseInt(b) - parseInt(a))
        .map(year => {
          const monthOrder = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
          return {
            year,
            months: grouped[partner][year].sort((a, b) => monthOrder.indexOf(b.month) - monthOrder.indexOf(a.month)) // Descending month
          };
        });
      sortedGrouped.push({ partner, years });
    });
    
    return sortedGrouped;
  }, [months]);

  const ALL_COLUMNS = [
    { key: 'fg_sow_po', label: 'FG SOW/PO' },
    { key: 'period_month', label: 'Period/Month' },
    { key: 'csv_year', label: 'Year' },
    { key: 'invoice_number', label: 'Invoice Number' },
    { key: 'customer_name', label: 'Customer Name' },
    { key: 'description', label: 'Description' },
    { key: 'part_sku', label: 'Part/SKU' },
    { key: 'unit_price', label: 'Unit Price' },
    { key: 'total', label: 'TOTAL' },
    { key: 'notes', label: 'Notes' },
    { key: 'approval_date', label: 'Approval date' },
    { key: 'car', label: 'CAR' },
    { key: 'legal_name', label: 'Legal name' },
    { key: 'service_level', label: 'Service level' },
    { key: 'line_item_description', label: 'Line item Description' },
    { key: 'mapping_status', label: 'Mapping' },
    { key: 'wbs_code', label: 'WBS Code' },
    { key: 'mat', label: 'MAT' },
    { key: 'telus_unit_price', label: 'TELUS UNIT PRICE' },
    { key: 'ai_mapping_status', label: 'AI Status' }
  ];

  useEffect(() => {
    const loadData = async () => {
      setMonths(await fetchMonths());
      const fetchedPartners = await fetchPartners();
      setPartners(fetchedPartners);
      if (fetchedPartners.length > 0) {
        setPartner(fetchedPartners[0].name);
      }
    };
    loadData();
  }, []);

  const ALWAYS_VISIBLE = ['customer_name', 'part_sku', 'description', 'unit_price', 'total', 'service_level', 'wbs_code', 'mat', 'mapping_status', 'ai_mapping_status'];

  const getPreviousMonthYear = (m: string, y: string) => {
    const monthsList = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const index = monthsList.indexOf(m);
    if (index === -1 || !y) return null;
    
    let prevMonthIndex = index - 1;
    let prevYear = parseInt(y, 10);
    
    if (prevMonthIndex < 0) {
      prevMonthIndex = 11;
      prevYear -= 1;
    }
    
    return {
      month: monthsList[prevMonthIndex],
      year: prevYear.toString()
    };
  };

  const fetchEntries = async (p: string, m: string, y: string) => {
    try {
      const res = await fetch(`/api/dbr/${p}/${m}/${y}`);
      if (!res.ok) {
        throw new Error('Failed to fetch entries');
      }
      const data = await res.json();
      const entriesData = Array.isArray(data) ? data : [];
      setEntries(entriesData);

      // Determine active columns from data in a single pass
      if (entriesData.length > 0) {
        const hasValue = new Set<string>();
        entriesData.forEach((entry: any) => {
          ALL_COLUMNS.forEach(col => {
            if (!hasValue.has(col.key)) {
              const val = entry[col.key];
              if (val !== null && val !== '' && val !== 0) {
                hasValue.add(col.key);
              }
            }
          });
        });

        const active = ALL_COLUMNS.filter(col => 
          ALWAYS_VISIBLE.includes(col.key) || hasValue.has(col.key)
        );
        setActiveColumns(active);
      } else {
        setActiveColumns([]);
      }
    } catch (error) {
      console.error('Error fetching entries:', error);
      setEntries([]);
      setActiveColumns([]);
    }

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
  };

  const processExcelBuffer = async (arrayBuffer: ArrayBuffer, fileName: string, loadingToast: string) => {
    let wb;
    try {
      wb = XLSX.read(arrayBuffer, { type: 'array' });
    } catch (parseError) {
      console.error(`File parsing error for ${fileName}:`, parseError);
      throw new Error(`Failed to parse ${fileName}. Please ensure it is a valid CSV or Excel file.`);
    }
    
    const wsname = wb.SheetNames[0];
    const ws = wb.Sheets[wsname];
    const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
    
    if (!rawData || rawData.length === 0) {
      throw new Error(`The file ${fileName} is empty or could not be read.`);
    }

    const headerRow = rawData[0];
    const dataRows = rawData.slice(1);

    const findCol = (names: string[]) => {
      return headerRow.findIndex(h => h && names.some(n => String(h).trim().toLowerCase() === n.toLowerCase()));
    };

    const mapping = {
      fg_sow_po: findCol(['FG SOW/PO', 'FG SOW', 'PO']),
      period_month: findCol(['Period/Month', 'Period', 'Month']),
      csv_year: findCol(['Year']),
      invoice_number: findCol(['Invoice Number', 'Invoice']),
      customer_name: findCol(['Customer Name', 'Customer']),
      description: findCol(['Description']),
      part_sku: findCol(['Part/SKU', 'Part', 'SKU', 'Item']) !== -1 ? findCol(['Part/SKU', 'Part', 'SKU', 'Item']) : 6,
      qty: findCol(['QTY', 'Quantity']) !== -1 ? findCol(['QTY', 'Quantity']) : 7,
      unit_price: findCol(['Unit Price', 'Price', 'TELUS UNIT PRICE']) !== -1 ? findCol(['Unit Price', 'Price', 'TELUS UNIT PRICE']) : 16,
      total: findCol(['TOTAL', 'Total Price', 'Amount']),
      notes: findCol(['Notes', 'Note']),
      approval_date: findCol(['Approval date', 'Approval Date']),
      mat: findCol(['MAT', 'Mat']),
      car: findCol(['CAR', 'Car']),
      legal_name: findCol(['Legal name', 'Legal Name']),
      service_level: findCol(['Service level', 'Service Level']),
      line_item_description: findCol(['Line item Description', 'Line Item Description']),
      wbs_code: findCol(['WBS code', 'WBS Code', 'WBS']),
    };

    const qty_2 = mapping.qty;
    const telus_unit_price = mapping.unit_price;

    const requiredCols = [
      { name: 'Customer Name', index: mapping.customer_name },
      { name: 'Part/SKU', index: mapping.part_sku },
      { name: 'QTY', index: mapping.qty },
      { name: 'Unit Price', index: mapping.unit_price }
    ];
    
    const missingCols = requiredCols.filter(c => c.index === -1);
    if (missingCols.length > 0) {
      throw new Error(`Missing required columns in ${fileName}: ${missingCols.map(c => c.name).join(', ')}.`);
    }

    const active = ALL_COLUMNS.filter(col => {
      if (ALWAYS_VISIBLE.includes(col.key)) return true;
      if (col.key === 'qty_2' || col.key === 'telus_unit_price') return true;
      const mapKey = col.key as keyof typeof mapping;
      const val = mapping[mapKey];
      return val !== undefined && val !== -1;
    });
    setActiveColumns(active);

    const getVal = (row: any[], index: number) => {
      if (index === -1 || index >= row.length) return '';
      const val = row[index] === undefined || row[index] === null ? '' : row[index];
      if (typeof val === 'string') {
        let cleaned = val
          .replace(/_x([0-9a-fA-F]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
          .replace(/\u00A0/g, ' ')
          .replace(/[\u2018\u2019]/g, "'")
          .replace(/[\u201C\u201D]/g, '"')
          .replace(/[\u2013\u2014]/g, '-')
          .replace(/[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
          .trim();

        try {
          cleaned = decodeURIComponent(escape(cleaned));
        } catch (e) {}
        return cleaned;
      }
      return val;
    };

    const getNum = (row: any[], index: number) => {
      const val = getVal(row, index);
      if (typeof val === 'number') return val;
      if (typeof val === 'string') {
        const parsed = parseFloat(val.replace(/[^0-9.-]+/g, ''));
        return isNaN(parsed) ? 0 : parsed;
      }
      return 0;
    };

    const prevEntriesMap = new Map<string, DBREntry>();
    previousEntries.forEach(p => {
      const key = `${p.fg_sow_po}|${p.customer_name}|${p.part_sku}|${p.description}`;
      prevEntriesMap.set(key, p);
    });

    let skippedRows = 0;
    const validDataRows = dataRows.filter(row => {
      if (!row || row.length === 0) return false;
      const hasCustomer = getVal(row, mapping.customer_name);
      const hasSku = getVal(row, mapping.part_sku);
      if (!hasCustomer && !hasSku) {
        skippedRows++;
        return false;
      }
      return true;
    });

    if (validDataRows.length === 0) {
      throw new Error(`No valid data rows found in ${fileName}.`);
    }

    const formattedData = validDataRows.map((row: any[]) => {
      const fg_sow_po = getVal(row, mapping.fg_sow_po) || '';
      const customer_name = getVal(row, mapping.customer_name) || '';
      const description = getVal(row, mapping.description) || '';
      const part_sku = getVal(row, mapping.part_sku) || '';
      
      let approval_date = getVal(row, mapping.approval_date) || '';
      if (typeof approval_date === 'number') {
        const date = new Date((approval_date - (25567 + 2)) * 86400 * 1000);
        if (!isNaN(date.getTime())) {
          approval_date = date.toISOString().split('T')[0];
        }
      } else if (approval_date) {
        const date = new Date(approval_date);
        if (!isNaN(date.getTime())) {
          approval_date = date.toISOString().split('T')[0];
        }
      }

      const q2 = getNum(row, qty_2);
      const tup = getNum(row, telus_unit_price);
      
      const key = `${fg_sow_po}|${customer_name}|${part_sku}|${description}`;
      const prevEntry = prevEntriesMap.get(key);

      let car = getVal(row, mapping.car);
      let legal_name = getVal(row, mapping.legal_name);
      let service_level = getVal(row, mapping.service_level);
      let line_item_description = getVal(row, mapping.line_item_description);
      let final_telus_unit_price = tup;

      if (prevEntry) {
        if (!car) car = prevEntry.car || '';
        if (!legal_name) legal_name = prevEntry.legal_name || '';
        if (!service_level) service_level = prevEntry.service_level || '';
        if (!line_item_description) line_item_description = prevEntry.line_item_description || '';
        if (!final_telus_unit_price && prevEntry.telus_unit_price) final_telus_unit_price = prevEntry.telus_unit_price;
      }

      const rawWbsCode = getVal(row, mapping.wbs_code) || '';
      let wbs = '';
      let wbs_otc = '';
      
      if (rawWbsCode.toString().toUpperCase().endsWith('.OTC')) {
        wbs_otc = rawWbsCode;
        wbs = rawWbsCode.toString().substring(0, rawWbsCode.toString().lastIndexOf('.'));
      } else {
        wbs = rawWbsCode;
      }

      return {
        fg_sow_po,
        period_month: getVal(row, mapping.period_month),
        csv_year: getVal(row, mapping.csv_year),
        invoice_number: getVal(row, mapping.invoice_number),
        customer_name,
        description,
        part_sku,
        qty: q2,
        unit_price: final_telus_unit_price,
        total: q2 * final_telus_unit_price,
        notes: getVal(row, mapping.notes) || '',
        approval_date,
        mat: getVal(row, mapping.mat),
        car,
        legal_name,
        service_level,
        line_item_description,
        wbs_code: wbs || wbs_otc,
        wbs: wbs,
        wbs_otc: wbs_otc,
        qty_2: q2,
        telus_unit_price: final_telus_unit_price,
        telus_total: q2 * final_telus_unit_price
      };
    });

    return { formattedData, skippedRows };
  };

  const processFile = async (file: File) => {
    if (!partner || !month || !year) {
      toast.error('Please select partner, month and year first');
      return;
    }

    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      toast.error('File is too large. Please upload a file smaller than 50MB.');
      return;
    }

    const isLocked = months.find(m => m.partner === partner && m.month === month && m.year === year)?.is_locked === 1;
    if (isLocked) {
      toast.error('This month is finalized and cannot be overwritten.');
      return;
    }

    setIsUploading(true);
    const loadingToast = toast.loading('Processing file(s)...');

    try {
      let allFormattedData: any[] = [];
      let totalSkippedRows = 0;
      let processedFiles: string[] = [];

      if (file.name.endsWith('.zip')) {
        const zip = new JSZip();
        const zipContent = await zip.loadAsync(file);
        
        for (const [filename, zipEntry] of Object.entries(zipContent.files)) {
          const lowerFilename = filename.toLowerCase();
          if (!zipEntry.dir && 
              !filename.includes('__MACOSX') && 
              !filename.split('/').pop()?.startsWith('._') &&
              (lowerFilename.endsWith('.xlsx') || lowerFilename.endsWith('.xls') || lowerFilename.endsWith('.csv'))) {
            const arrayBuffer = await zipEntry.async('arraybuffer');
            try {
              const { formattedData, skippedRows } = await processExcelBuffer(arrayBuffer, filename, loadingToast);
              allFormattedData = [...allFormattedData, ...formattedData];
              totalSkippedRows += skippedRows;
              processedFiles.push(filename);
            } catch (err: any) {
              toast.error(`Error in ${filename}: ${err.message}`, { id: loadingToast, duration: 6000 });
            }
          }
        }
        
        if (allFormattedData.length === 0) {
          throw new Error('No valid data found in the zip file.');
        }
      } else {
        const arrayBuffer = await file.arrayBuffer();
        const { formattedData, skippedRows } = await processExcelBuffer(arrayBuffer, file.name, loadingToast);
        allFormattedData = formattedData;
        totalSkippedRows = skippedRows;
        processedFiles.push(file.name);
      }

      const parseMonth = (m: any, defaultMonth: string): string => {
        if (!m) return defaultMonth;
        const str = String(m).trim().toLowerCase();
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const shortNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
        
        const idx = shortNames.findIndex(s => str.startsWith(s));
        if (idx !== -1) return monthNames[idx];
        
        const num = parseInt(str);
        if (!isNaN(num) && num >= 1 && num <= 12) return monthNames[num - 1];
        
        return defaultMonth;
      };

      const parseYear = (y: any, defaultYear: string): string => {
        if (!y) return defaultYear;
        const str = String(y).trim();
        const num = parseInt(str);
        if (!isNaN(num) && num > 2000 && num < 2100) return num.toString();
        return defaultYear;
      };

      const groupedData: Record<string, any[]> = {};
      
      allFormattedData.forEach(row => {
        const rowMonth = parseMonth(row.period_month, month);
        const rowYear = parseYear(row.csv_year, year);
        
        row.period_month = rowMonth;
        row.csv_year = rowYear;
        
        const key = `${rowMonth}|${rowYear}`;
        if (!groupedData[key]) {
          groupedData[key] = [];
        }
        groupedData[key].push(row);
      });

      let totalNewCustomers = 0;
      let totalUploaded = 0;
      
      let lastGroupMonth = month;
      let lastGroupYear = year;

      for (const [key, groupRows] of Object.entries(groupedData)) {
        const [groupMonth, groupYear] = key.split('|');
        lastGroupMonth = groupMonth;
        lastGroupYear = groupYear;
        
        const response = await fetch(`/api/dbr/${partner}/${groupMonth}/${groupYear}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(groupRows)
        });
        
        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error || `Failed to upload for ${groupMonth} ${groupYear}`);
        }
        
        const result = await response.json();
        if (result.newCustomers) {
          totalNewCustomers += result.newCustomers.length;
        }
        totalUploaded += groupRows.length;
      }
      
      setMonth(lastGroupMonth);
      setYear(lastGroupYear);
      fetchEntries(partner, lastGroupMonth, lastGroupYear);
      setMonths(await fetchMonths());
      
      if (totalNewCustomers > 0) {
        toast.success(
          (t) => (
            <div>
              <p className="font-bold mb-1">Uploaded successfully!</p>
              <p className="text-sm">Added {totalNewCustomers} new customer(s) to the database. Please update their details in the Customers tab.</p>
              {Object.keys(groupedData).length > 1 && (
                <p className="text-xs mt-2 text-telus-green font-medium">Split into {Object.keys(groupedData).length} different months automatically.</p>
              )}
              {totalSkippedRows > 0 && (
                <p className="text-xs mt-2 text-amber-600 font-medium">Skipped {totalSkippedRows} empty or invalid rows.</p>
              )}
              {processedFiles.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-bold">Processed Files:</p>
                  <ul className="text-[10px] list-disc pl-4 max-h-20 overflow-y-auto">
                    {processedFiles.map((f, i) => <li key={i}>{f.split('/').pop()}</li>)}
                  </ul>
                </div>
              )}
            </div>
          ),
          { id: loadingToast, duration: 6000 }
        );
      } else {
        toast.success(
          (t) => (
            <div>
              <p className="font-bold mb-1">Uploaded successfully!</p>
              <p className="text-sm">Successfully uploaded {totalUploaded} entries.</p>
              {Object.keys(groupedData).length > 1 && (
                <p className="text-xs mt-2 text-telus-green font-medium">Split into {Object.keys(groupedData).length} different months automatically.</p>
              )}
              {totalSkippedRows > 0 && (
                <p className="text-xs mt-2 text-amber-600 font-medium">Skipped {totalSkippedRows} empty or invalid rows.</p>
              )}
              {processedFiles.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-bold">Processed Files:</p>
                  <ul className="text-[10px] list-disc pl-4 max-h-20 overflow-y-auto">
                    {processedFiles.map((f, i) => <li key={i}>{f.split('/').pop()}</li>)}
                  </ul>
                </div>
              )}
            </div>
          ),
          { id: loadingToast, duration: 6000 }
        );
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Failed to process the file.', { id: loadingToast });
    } finally {
      setIsUploading(false);
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      processFile(acceptedFiles[0]);
    }
  }, [partner, month, year, months]);

  const onDropRejected = useCallback((fileRejections: any[]) => {
    if (fileRejections.length > 0) {
      const error = fileRejections[0].errors[0];
      if (error.code === 'file-invalid-type') {
        toast.error('Invalid file type. Please upload a CSV or Excel file.');
      } else if (error.code === 'file-too-large') {
        toast.error('File is too large. Please upload a file smaller than 50MB.');
      } else {
        toast.error(error.message || 'Failed to upload file.');
      }
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    onDropRejected,
    maxSize: 50 * 1024 * 1024, // 50MB
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv'],
      'application/zip': ['.zip'],
      'application/x-zip-compressed': ['.zip']
    },
    multiple: false,
    disabled: !partner || !month || !year || isUploading
  });

  const handleMonthSelect = (p: string, m: string, y: string) => {
    setPartner(p);
    setMonth(m);
    setYear(y);
    fetchEntries(p, m, y);
  };

  const handleEdit = (entry: DBREntry) => {
    setEditingId(entry.id || null);
    setEditForm(entry);
  };

  const handleSave = async () => {
    if (editingId) {
      const loadingToast = toast.loading('Saving changes...');
      try {
        const res = await fetch(`/api/dbr/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editForm)
        });
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to save changes');
        }
        await fetchEntries(partner, month, year);
        toast.success('Entry updated successfully', { id: loadingToast });
        setEditingId(null);
        setEditForm({});
      } catch (error: any) {
        toast.error(error.message || 'Failed to save changes', { id: loadingToast });
      }
    } else {
      setEditingId(null);
      setEditForm({});
    }
  };

  const handleToggleLock = async (p: string, m: string, y: string, currentLockStatus: number) => {
    const action = currentLockStatus ? 'Unlocking' : 'Locking';
    const loadingToast = toast.loading(`${action} month...`);
    try {
      const res = await fetch('/api/dbr/months/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partner: p, month: m, year: y, is_locked: !currentLockStatus })
      });
      if (!res.ok) {
        throw new Error('Failed to update lock status');
      }
      setMonths(await fetchMonths());
      toast.success(`Month ${currentLockStatus ? 'unlocked' : 'locked'} successfully`, { id: loadingToast });
    } catch (error) {
      toast.error(`Failed to ${action.toLowerCase()} month`, { id: loadingToast });
    }
  };

  const handleSuggestMapping = async (entry: DBREntry) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      toast.error('AI API Key is not configured.');
      return;
    }

    const currentPartner = partners.find(p => p.name === partner);
    if (!currentPartner) return;

    setLoadingAI(entry.id || null);
    setMappingResults(prev => ({ ...prev, [entry.id!]: 'processing' }));
    try {
      const suggestion = await suggestMapping(entry, currentPartner.services);
      if (suggestion && suggestion.confidence > 0.6) {
        // Automatically update the entry with the suggestion
        const updatedEntry = {
          ...entry,
          service_level: suggestion.line_item_description,
          line_item_description: suggestion.line_item_description,
          wbs_code: suggestion.wbs_code || entry.wbs_code,
          mat: suggestion.mat || entry.mat,
        };
        
        const res = await fetch(`/api/dbr/${entry.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedEntry)
        });
        
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to update entry');
        }
        
        await fetchEntries(partner, month, year);
        toast.success(`AI suggested: ${suggestion.line_item_description}`);
        setMappingResults(prev => ({ ...prev, [entry.id!]: 'success' }));
      } else {
        toast.error("AI couldn't find a high-confidence mapping.");
        setMappingResults(prev => ({ ...prev, [entry.id!]: 'failure' }));
      }
    } catch (error) {
      console.error("AI Suggestion failed:", error);
      toast.error("AI mapping failed.");
      setMappingResults(prev => ({ ...prev, [entry.id!]: 'failure' }));
    } finally {
      setLoadingAI(null);
    }
  };

  const handleSuggestAllMappings = async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      toast.error('AI API Key is not configured. Please check your settings.');
      return;
    }

    const currentPartner = partners.find(p => p.name === partner);
    if (!currentPartner || entries.length === 0) return;

    const unmappedEntries = entries.filter(e => !e.service_level || String(e.service_level).trim() === '');
    if (unmappedEntries.length === 0) {
      toast.success('All entries already have mappings.');
      return;
    }

    setIsProcessingAI(true);
    const loadingToast = toast.loading(`AI is processing ${unmappedEntries.length} entries...`);
    
    let successCount = 0;
    try {
      for (const entry of unmappedEntries) {
        try {
          const suggestion = await suggestMapping(entry, currentPartner.services);
          if (suggestion && suggestion.confidence > 0.6) {
            const updatedEntry = {
              ...entry,
              service_level: suggestion.line_item_description,
              line_item_description: suggestion.line_item_description,
              wbs_code: suggestion.wbs_code || entry.wbs_code,
              mat: suggestion.mat || entry.mat,
            };
            
            const res = await fetch(`/api/dbr/${entry.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(updatedEntry)
            });
            if (!res.ok) {
              const errorData = await res.json().catch(() => ({}));
              throw new Error(errorData.error || 'Failed to update entry');
            }
            successCount++;
          }
        } catch (err) {
          console.error(`Failed to map entry ${entry.id}:`, err);
          // Continue to next entry
        }
      }
      
      await fetchEntries(partner, month, year);
      toast.success(`AI successfully mapped ${successCount} entries.`, { id: loadingToast });
    } catch (error) {
      console.error("AI Bulk Suggestion failed:", error);
      toast.error("AI bulk mapping encountered an error.", { id: loadingToast });
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleDeleteMonth = async (p: string, m: string, y: string) => {
    const loadingToast = toast.loading('Deleting month data...');
    try {
      const res = await fetch(`/api/dbr/${p}/${m}/${y}`, { method: 'DELETE' });
      if (!res.ok) {
        throw new Error('Failed to delete month data');
      }
      if (partner === p && month === m && year === y) {
        setEntries([]);
        setMonth('');
        setYear('');
      }
      setMonths(await fetchMonths());
      toast.success('Month data deleted successfully', { id: loadingToast });
    } catch (error) {
      toast.error('Failed to delete month data', { id: loadingToast });
    }
    setConfirmDelete(null);
  };

  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 50,
  });

  const columnHelper = createColumnHelper<DBREntry>();

  const columns = useMemo(() => {
    const cols: any[] = activeColumns.map(col => 
      columnHelper.accessor(col.key as keyof DBREntry, {
        header: col.label,
        cell: info => {
          const { editingId, editForm, setEditForm, previousEntriesMap, partners, partner, mappingResults } = info.table.options.meta as any;
          const entry = info.row.original;
          const isEditing = editingId === entry.id;
          
          if (isEditing && !['mapping_status', 'ai_mapping_status'].includes(col.key)) {
            if (col.key === 'csv_year') {
              return (
              <CustomDropdown
                options={['2024', '2025', '2026', '2027', '2028', '2029', '2030'].map(y => ({ value: y, label: y }))}
                value={(editForm as any)?.[col.key] ?? ''}
                onChange={val => setEditForm({...editForm, [col.key]: val})}
                placeholder="Select Year"
              />
              );
            }
            return (
              <input 
                type={col.key.includes('qty') || col.key.includes('price') || col.key === 'total' ? 'number' : 'text'} 
                className="border border-gray-200 rounded-lg px-3 py-1.5 w-full min-w-[120px] focus:ring-2 focus:ring-telus-purple focus:border-transparent outline-none transition-all text-sm" 
                value={(editForm as any)?.[col.key] ?? ''} 
                onChange={e => {
                  const val = e.target.value;
                  const parsed = e.target.type === 'number' ? (val === '' ? null : parseFloat(val)) : val;
                  setEditForm({...editForm, [col.key]: parsed});
                }} 
              />
            );
          }

          const lookupKey = `${entry.fg_sow_po}|${entry.customer_name}|${entry.description}|${entry.part_sku}`;
          const prevEntry = previousEntriesMap?.get(lookupKey);
          
          const isNewRow = !prevEntry && previousEntriesMap?.size > 0;
          
          let cellClass = "text-sm text-gray-600 dark:text-gray-300";
          if (isNewRow) cellClass = "text-sm text-telus-green font-medium";
          else if (prevEntry && prevEntry[col.key as keyof DBREntry] !== entry[col.key as keyof DBREntry]) {
            cellClass = "text-sm bg-yellow-50 font-bold text-yellow-700";
          }

          const value = info.getValue();
          
          if (col.key === 'mapping_status') {
            const currentPartner = partners?.find((p: any) => p.name === partner);
            if (!currentPartner) return null;
            
            const isOtc = entry.mat && entry.mat === currentPartner.mat_code_otc;
            const isMrc = entry.mat && entry.mat === currentPartner.mat_code_mrc;
            
            if (isOtc) return <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">OTC</span>;
            if (isMrc) return <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">MRC</span>;
            return <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">Unmapped</span>;
          }

          if (col.key === 'ai_mapping_status') {
            const status = mappingResults?.[entry.id!];
            if (status === 'processing') return <Loader2 className="w-4 h-4 animate-spin text-telus-purple" />;
            if (status === 'success') return <span className="text-telus-green font-bold text-xs">✓</span>;
            if (status === 'failure') return <span className="text-red-500 font-bold text-xs">✗</span>;
            return null;
          }

          const displayValue = col.key.includes('price') || col.key === 'total' 
            ? `$${(typeof value === 'number' ? value : Number(value) || 0).toFixed(2)}` 
            : fixEncoding(value as string);

          return <div className={cellClass}>{displayValue}</div>;
        }
      })
    );
    
    cols.push(
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: info => {
          const { editingId, setEditingId, handleSave, handleSuggestMapping, loadingAI } = info.table.options.meta as any;
          const entry = info.row.original;
          const isEditing = editingId === entry.id;

          if (isEditing) {
            return (
              <div className="flex space-x-2">
                <button onClick={handleSave} className="text-telus-green hover:text-telus-green/80 font-bold text-xs uppercase tracking-wider">Save</button>
                <button onClick={() => setEditingId(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 font-bold text-xs uppercase tracking-wider">Cancel</button>
              </div>
            );
          }

          return (
            <div className="flex items-center justify-end space-x-3">
              {(!entry.service_level || String(entry.service_level).trim() === '') && (
                <button 
                  onClick={() => handleSuggestMapping(entry)}
                  disabled={loadingAI === entry.id}
                  className="text-telus-purple hover:text-telus-purple/80 transition-colors p-1 rounded-full hover:bg-telus-purple/5"
                  title="Suggest mapping using AI"
                >
                  {loadingAI === entry.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                </button>
              )}
              <button 
                onClick={() => {
                  const { setEditingId, setEditForm } = info.table.options.meta as any;
                  setEditingId(entry.id || null);
                  setEditForm(entry);
                }} 
                className="text-telus-purple hover:text-telus-purple/80 transition-colors"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
          );
        }
      })
    );

    return cols;
  }, [activeColumns]);

  const stats = useMemo(() => {
    if (filteredEntries.length === 0) return null;
    
    let totalRevenue = 0;
    let missingWbs = 0;
    let missingMat = 0;
    const customers = new Set();
    
    filteredEntries.forEach(e => {
      totalRevenue += (e.telus_total || 0);
      if (!e.wbs_code) missingWbs++;
      if (!e.mat) missingMat++;
      if (e.customer_name) customers.add(e.customer_name);
    });
    
    return {
      totalRevenue,
      missingWbs,
      missingMat,
      uniqueCustomers: customers.size
    };
  }, [filteredEntries]);

  const table = useReactTable({
    data: filteredEntries,
    columns,
    state: {
      sorting,
      pagination,
    },
    meta: {
      editingId,
      editForm,
      setEditForm,
      setEditingId,
      handleSave,
      handleSuggestMapping,
      loadingAI,
      mappingResults,
      partners,
      partner,
      previousEntriesMap
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <div className="space-y-8">
      <div className="glass-card p-8">
        <div className="md:grid md:grid-cols-3 md:gap-8">
          <div className="md:col-span-1">
            <h3 className="text-2xl font-bold text-telus-purple">Upload DBR</h3>
            <p className="mt-2 text-sm text-gray-500 font-medium">
              Upload your Detailed Billing Report for a specific month and year.
            </p>
          </div>
          <div className="mt-5 md:mt-0 md:col-span-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Partner</label>
                <CustomDropdown
                  options={partners.map(p => ({ value: p.name, label: p.name }))}
                  value={partner}
                  onChange={setPartner}
                  placeholder="Select Partner"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Month</label>
                <CustomDropdown
                  options={['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map(m => ({ value: m, label: m }))}
                  value={month}
                  onChange={setMonth}
                  placeholder="Select Month"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Year</label>
                <CustomDropdown
                  options={['2024', '2025', '2026', '2027', '2028', '2029', '2030'].map(y => ({ value: y, label: y }))}
                  value={year}
                  onChange={setYear}
                  placeholder="Select Year"
                />
              </div>

              <div className="sm:col-span-3">
                <div 
                  {...getRootProps()} 
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors duration-200 ${
                    isDragActive ? 'border-telus-purple bg-telus-purple/5' : 'border-gray-300 dark:border-gray-600 hover:border-telus-purple dark:hover:border-telus-purple hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  } ${(!partner || !month || !year || isUploading) ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <input {...getInputProps()} />
                  <div className="flex flex-col items-center justify-center space-y-3">
                    {isUploading ? (
                      <Loader2 className="w-10 h-10 text-telus-purple animate-spin" />
                    ) : (
                      <Upload className={`w-10 h-10 ${isDragActive ? 'text-telus-purple' : 'text-gray-400'}`} />
                    )}
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      {isUploading ? (
                        <span className="font-medium text-telus-purple">Processing file...</span>
                      ) : isDragActive ? (
                        <span className="font-medium text-telus-purple">Drop the file here...</span>
                      ) : (
                        <>
                          <span className="font-medium text-telus-purple">Click to upload</span> or drag and drop
                        </>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">XLSX, XLS, CSV, or ZIP up to 50MB</p>
                  </div>
                </div>
                <div className="flex justify-end mt-2">
                  <a href="/dbr_template.csv" download className="text-sm text-telus-purple hover:underline font-medium flex items-center gap-1">
                    Download CSV Template
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {entries.length === 0 && (
        <div className="glass-card p-12 text-center flex flex-col items-center justify-center space-y-4">
          <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-full">
            <FileSpreadsheet className="w-12 h-12 text-gray-300 dark:text-gray-600" />
          </div>
          <div className="max-w-xs">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">No DBR Selected</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Select a month from the "Available DBRs" section below or upload a new file to get started.
            </p>
          </div>
        </div>
      )}

      {months.length > 0 && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">Available DBRs</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {groupedMonths.map(({ partner: p, years }) => (
              <div key={p} className="glass-card p-4 flex flex-col h-full">
                <div className="flex items-center mb-4 pb-3 border-b border-gray-100 dark:border-gray-800">
                  <div className="w-8 h-8 bg-telus-purple/10 dark:bg-telus-purple/20 rounded-lg flex items-center justify-center mr-3">
                    <FileSpreadsheet className="w-4 h-4 text-telus-purple dark:text-purple-300" />
                  </div>
                  <h4 className="text-base font-bold text-gray-900 dark:text-white">{p}</h4>
                </div>
                
                <div className="space-y-4 flex-1">
                  {years.map(({ year: y, months: ms }) => (
                    <div key={y}>
                      <h5 className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2 flex items-center">
                        <span className="bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-md">{y}</span>
                      </h5>
                      <div className="flex flex-wrap gap-1.5">
                        {ms.map((m, i) => (
                          <div key={i} className={`group relative inline-flex items-center rounded-lg px-2 py-1 text-xs font-medium transition-all duration-200 ${m.is_locked ? 'bg-telus-purple/5 dark:bg-telus-purple/20 text-telus-purple dark:text-purple-300 border border-telus-purple/20 dark:border-telus-purple/40' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-telus-purple dark:hover:border-telus-purple hover:shadow-sm'}`}>
                            <button 
                              onClick={() => handleMonthSelect(m.partner, m.month, m.year)}
                              className="hover:text-telus-purple dark:hover:text-purple-400 flex items-center"
                            >
                              {m.is_locked ? <Lock className="w-2.5 h-2.5 mr-1 opacity-70" /> : null}
                              {m.month.substring(0, 3)}
                            </button>
                            
                            <div className="flex items-center ml-1.5 pl-1.5 border-l border-gray-200/50 dark:border-gray-700/50 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => handleToggleLock(m.partner, m.month, m.year, m.is_locked)}
                                className="text-gray-400 dark:text-gray-500 hover:text-telus-purple dark:hover:text-purple-400 transition-colors p-0.5"
                                title={m.is_locked ? "Unlock to allow edits" : "Finalize and lock"}
                              >
                                {m.is_locked ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                              </button>
                              
                              {!m.is_locked && (
                                confirmDelete?.p === m.partner && confirmDelete?.m === m.month && confirmDelete?.y === m.year ? (
                                  <div className="flex items-center ml-1 bg-red-50 dark:bg-red-900/30 rounded px-1">
                                    <button 
                                      onClick={() => handleDeleteMonth(m.partner, m.month, m.year)}
                                      className="text-red-600 dark:text-red-400 font-bold text-[9px] uppercase px-1 py-0.5 hover:bg-red-100 dark:hover:bg-red-900/50 rounded"
                                    >
                                      Yes
                                    </button>
                                    <button 
                                      onClick={() => setConfirmDelete(null)}
                                      className="text-gray-500 dark:text-gray-400 font-bold text-[9px] uppercase px-1 py-0.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button 
                                    onClick={() => setConfirmDelete({p: m.partner, m: m.month, y: m.year})}
                                    className="text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors p-0.5 ml-1"
                                    title="Delete month"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className="space-y-6">
          {/* Summary Stats */}
          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-card p-6 border-l-4 border-telus-purple">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Total Revenue</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">${stats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <div className="glass-card p-6 border-l-4 border-amber-500">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Missing Mappings</p>
                <div className="flex items-baseline gap-2">
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">{stats.missingWbs + stats.missingMat}</p>
                  <p className="text-xs text-gray-500">({stats.missingWbs} WBS, {stats.missingMat} MAT)</p>
                </div>
              </div>
              <div className="glass-card p-6 border-l-4 border-blue-500">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Unique Customers</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{stats.uniqueCustomers}</p>
              </div>
            </div>
          )}

          <div className="glass-card overflow-hidden">
          <div className="px-8 py-6 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50/50 dark:bg-gray-800/50">
            <div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                DBR Entries: {partner}
              </h3>
              <p className="text-xs font-medium text-telus-purple uppercase tracking-widest mt-1">
                {month} {year} &bull; {filteredEntries.length} items
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={handleSuggestAllMappings}
                disabled={isProcessingAI || entries.filter(e => !e.service_level || e.service_level === '' || !e.wbs_code || !e.mat).length === 0}
                className="btn-telus-outline py-2 px-4 text-xs"
              >
                {isProcessingAI ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-2" />
                ) : (
                  <Sparkles className="w-3 h-3 mr-2" />
                )}
                AI Auto-Map All
              </button>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search entries..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-4 pr-10 py-2 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl text-sm focus:ring-2 focus:ring-telus-purple outline-none w-64 text-gray-900 dark:text-white"
                />
                {searchTerm && (
                  <button 
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {previousEntries.length > 0 && (
                <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-telus-green/20 rounded-full"></span> 
                    New Row
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-yellow-100 rounded-full"></span> 
                    Changed
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="overflow-x-auto max-h-[600px]">
            <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0 z-20 shadow-sm">
                {table.getHeaderGroups().map(headerGroup => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map(header => (
                      <th 
                        key={header.id} 
                        className={`px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-gray-50 dark:bg-gray-800 ${
                          header.id === 'actions' ? 'sticky right-0 shadow-[-4px_0_6px_-1px_rgba(0,0,0,0.05)] z-30' : ''
                        } ${header.column.getCanSort() ? 'cursor-pointer select-none' : ''}`}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <div className="flex items-center gap-2">
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                          {header.column.getCanSort() && (
                            <ArrowUpDown className="w-3 h-3 text-gray-300" />
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-50 dark:divide-gray-700/50">
                {table.getRowModel().rows.map(row => {
                  const entry = row.original;
                  const lookupKey = `${entry.fg_sow_po}|${entry.customer_name}|${entry.description}|${entry.part_sku}`;
                  const prevEntry = previousEntriesMap.get(lookupKey);
                  const isNewRow = !prevEntry && previousEntries.length > 0;
                  const hasMissingData = !entry.wbs_code || !entry.mat;
                  const rowClass = isNewRow 
                    ? 'bg-telus-green/5 dark:bg-telus-green/10' 
                    : hasMissingData 
                      ? 'bg-amber-50/30 dark:bg-amber-900/10 hover:bg-amber-50/50 dark:hover:bg-amber-900/20 transition-colors'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors';

                  return (
                    <tr key={row.id} className={rowClass}>
                      {row.getVisibleCells().map(cell => (
                        <td 
                          key={cell.id} 
                          className={`px-6 py-4 whitespace-nowrap ${
                            cell.column.id === 'actions' ? `sticky right-0 shadow-[-4px_0_6px_-1px_rgba(0,0,0,0.05)] ${isNewRow ? 'bg-telus-green/5 dark:bg-telus-green/10' : 'bg-white dark:bg-gray-800'}` : ''
                          } border-b border-gray-50 dark:border-gray-700/50`}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          
          {/* Pagination Controls */}
          <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                Showing {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1} to{' '}
                {Math.min((table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize, table.getFilteredRowModel().rows.length)} of{' '}
                {table.getFilteredRowModel().rows.length} entries
              </span>
              <div className="ml-4 w-24">
                <CustomDropdown
                  options={[10, 20, 50, 100].map(p => ({ value: p.toString(), label: `Show ${p}` }))}
                  value={table.getState().pagination.pageSize.toString()}
                  onChange={(val) => table.setPageSize(Number(val))}
                  placeholder="Size"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronsLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
              </button>
              <button
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
              </button>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300 mx-2">
                Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
              </span>
              <button
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-400" />
              </button>
              <button
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronsRight className="w-5 h-5 text-gray-600 dark:text-gray-400" />
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </div>
  );
}
