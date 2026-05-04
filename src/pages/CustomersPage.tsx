import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Customer } from '../types';
import { Upload, Plus, Trash2, Edit2, Save, X, FileSpreadsheet, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { fixEncoding } from '../utils/encoding';
import toast from 'react-hot-toast';
import { useDropzone } from 'react-dropzone';

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [partnersList, setPartnersList] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<Customer>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredCustomers = customers.filter(c => 
    c.legal_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.cfn?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.partners?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    fetchCustomers();
    fetchPartners();
  }, []);

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/customers');
      if (!res.ok) throw new Error('Failed to fetch customers');
      const data = await res.json();
      setCustomers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching customers:', error);
      setCustomers([]);
    }
  };

  const fetchPartners = async () => {
    try {
      const res = await fetch('/api/partners');
      if (!res.ok) throw new Error('Failed to fetch partners');
      const data = await res.json();
      setPartnersList(Array.isArray(data) ? data.map((p: any) => p.name) : []);
    } catch (err) {
      console.error('Failed to fetch partners', err);
      setPartnersList([]);
    }
  };

  const handleDownloadCSV = () => {
    const headers = ['CFN', 'Legal Name', 'Address', 'Postal Code', 'Country', 'Email', 'Hardcopy', 'Partners', 'WBS', 'WBS OTC'];
    
    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvContent = [
      headers.join(','),
      ...filteredCustomers.map(c => [
        escapeCSV(c.cfn),
        escapeCSV(c.legal_name),
        escapeCSV(c.address),
        escapeCSV(c.postal_code),
        escapeCSV(c.country),
        escapeCSV(c.email),
        escapeCSV(c.hardcopy),
        escapeCSV(c.partners),
        escapeCSV(c.wbs),
        escapeCSV(c.wbs_otc)
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `customers_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const arrayBuffer = evt.target?.result as ArrayBuffer;
        let wb;
        try {
          wb = XLSX.read(arrayBuffer, { type: 'array' });
        } catch (parseError) {
          console.error('File parsing error:', parseError);
          toast.error('Failed to parse the file. Please ensure it is a valid CSV or Excel file.');
          return;
        }
        
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        if (!data || data.length === 0) {
          toast.error('The uploaded file is empty or could not be read.');
          return;
        }

        const getValue = (row: any, keys: string[]) => {
          const rowKeys = Object.keys(row);
          for (const key of keys) {
            const normalizedTargetKey = key.trim().toLowerCase().replace(/[\s_]/g, '');
            const foundKey = rowKeys.find(k => k.trim().toLowerCase().replace(/[\s_]/g, '') === normalizedTargetKey);
            if (foundKey !== undefined) {
              const val = row[foundKey];
              return typeof val === 'string' ? fixEncoding(val) : val;
            }
          }
          return '';
        };

        const validData = data.filter((row: any) => {
          const legalName = getValue(row, ['Legal name', 'Legal Name', 'Customer Name', 'Customer']);
          return legalName && String(legalName).trim() !== '';
        });

        if (validData.length === 0) {
          const detectedHeaders = data.length > 0 ? Object.keys(data[0]).join(', ') : 'None';
          toast.error(`No valid customers found. Ensure a "Legal Name" or "Customer Name" column exists. Detected columns: ${detectedHeaders}`, { duration: 8000 });
          return;
        }

      const formattedData = validData.map((row: any) => {
        const partnersRaw = getValue(row, ['Partners', 'partners', 'Partner']) || '';
        const partners = partnersRaw.toString().replace(/;/g, ',').split(',').map((p: string) => p.trim()).filter(Boolean).join(', ');

        // CFN might be alphanumeric or contain hyphens, so we just convert it to a string
        const rawCfn = getValue(row, ['CFN', 'cfn']);
        const cfn = rawCfn ? String(rawCfn).trim() : '';

        const rawWbsCode = getValue(row, ['WBS', 'wbs', 'WBS Code']) || '';
        let wbs = '';
        let wbs_otc = '';
        
        if (rawWbsCode.toString().toUpperCase().endsWith('.OTC')) {
          wbs_otc = rawWbsCode;
          wbs = rawWbsCode.toString().substring(0, rawWbsCode.toString().lastIndexOf('.'));
        } else {
          wbs = rawWbsCode;
        }

        return {
          cfn: cfn,
          legal_name: getValue(row, ['Legal name', 'Legal Name', 'Customer Name', 'Customer']) || '',
          address: getValue(row, ['Address', 'address']) || '',
          postal_code: getValue(row, ['Postal code', 'Postal Code', 'Zip', 'Zip code']) || '',
          country: getValue(row, ['Country', 'country']) || '',
          email: getValue(row, ['Email to send invoice', 'Email', 'email']) || '',
          hardcopy: getValue(row, ['Hardcopy', 'hardcopy']) || '',
          partners: partners,
          wbs: wbs,
          wbs_otc: wbs_otc
        };
      });

      const loadingToast = toast.loading('Uploading customers...');
      try {
        const response = await fetch('/api/customers/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formattedData)
        });
        
        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error || 'Failed to upload customers');
        }
        
        fetchCustomers();
        toast.success(`Successfully uploaded ${formattedData.length} customers.`, { id: loadingToast });
      } catch (error: any) {
        console.error('Upload error:', error);
        toast.error(error.message || 'Failed to upload customers.', { id: loadingToast, duration: 6000 });
      }
      } catch (error: any) {
        console.error('File reading error:', error);
        toast.error('An error occurred while reading the file.');
      }
    };
    reader.readAsArrayBuffer(file);
  }, [fetchCustomers]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv']
    },
    multiple: false
  });

  const handleDelete = async (id: number) => {
    const loadingToast = toast.loading('Deleting customer...');
    try {
      const res = await fetch(`/api/customers/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete customer');
      fetchCustomers();
      toast.success('Customer deleted successfully.', { id: loadingToast });
    } catch (error) {
      console.error('Delete error:', error);
      toast.error('Failed to delete customer.', { id: loadingToast });
    }
    setConfirmDelete(null);
  };

  const handleEdit = (customer: Customer) => {
    setEditingId(customer.id);
    setEditForm(customer);
  };

  const handleSave = async () => {
    const loadingToast = toast.loading('Saving customer...');
    try {
      if (editingId === 0) {
        const res = await fetch('/api/customers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editForm)
        });
        if (!res.ok) throw new Error('Failed to create customer');
        setIsModalOpen(false);
      } else if (editingId !== null) {
        const res = await fetch(`/api/customers/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editForm)
        });
        if (!res.ok) throw new Error('Failed to update customer');
      }
      setEditingId(null);
      setEditForm({});
      fetchCustomers();
      toast.success('Customer saved successfully.', { id: loadingToast });
    } catch (error) {
      console.error('Save error:', error);
      toast.error('Failed to save customer.', { id: loadingToast });
    }
  };

  const handleAddNew = () => {
    setEditingId(0); // 0 means new
    setEditForm({
      cfn: '', legal_name: '', address: '', postal_code: '', country: '', email: '', hardcopy: '', partners: '', wbs: '', wbs_otc: ''
    });
    setIsModalOpen(true);
  };

  const handlePartnerToggle = (partner: string) => {
    const currentPartners = editForm.partners ? editForm.partners.split(',').map(p => p.trim()).filter(Boolean) : [];
    if (currentPartners.includes(partner)) {
      setEditForm({ ...editForm, partners: currentPartners.filter(p => p !== partner).join(', ') });
    } else {
      setEditForm({ ...editForm, partners: [...currentPartners, partner].join(', ') });
    }
  };

  const renderPartnerBadges = (partnersStr?: string) => {
    if (!partnersStr) return <span className="text-gray-400 text-xs italic">None</span>;
    const partners = partnersStr.split(',').map(p => p.trim()).filter(Boolean);
    return (
      <div className="flex flex-wrap gap-1">
        {partners.map(p => (
          <span key={p} className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-telus-purple/10 text-telus-purple border border-telus-purple/20">
            {p}
          </span>
        ))}
      </div>
    );
  };

  const renderPartnerSelector = () => {
    const currentPartners = editForm.partners ? editForm.partners.split(',').map(p => p.trim()).filter(Boolean) : [];
    return (
      <div className="flex flex-wrap gap-2">
        {partnersList.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => handlePartnerToggle(p)}
            className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-lg border transition-all duration-200 ${currentPartners.includes(p) ? 'bg-telus-purple text-white border-telus-purple shadow-sm' : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-telus-purple/50 dark:hover:border-telus-purple/50'}`}
          >
            {p}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-telus-purple">Customers</h1>
          <p className="text-sm text-gray-500 font-medium">Manage customer profiles and billing codes</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            placeholder="Search customers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="px-4 py-2 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white"
          />
          <input
            type="file"
            accept=".xlsx, .xls, .csv"
            className="hidden"
            ref={fileInputRef}
          />
          <button
            onClick={handleDownloadCSV}
            className="btn-telus-outline"
            title="Export current list to CSV"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-telus-outline"
          >
            <Upload className="w-4 h-4" />
            Bulk Upload
          </button>
          <button
            onClick={handleAddNew}
            className="btn-telus"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div 
          {...getRootProps()} 
          className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-200 ${
            isDragActive ? 'border-telus-purple bg-telus-purple/5' : 'border-gray-200 dark:border-gray-700 hover:border-telus-purple dark:hover:border-telus-purple hover:bg-gray-50 dark:hover:bg-gray-700/50'
          }`}
        >
          <input {...getInputProps()} />
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="p-4 bg-telus-purple/5 dark:bg-telus-purple/10 rounded-full">
              <FileSpreadsheet className={`w-10 h-10 ${isDragActive ? 'text-telus-purple' : 'text-gray-400 dark:text-gray-500'}`} />
            </div>
            <div className="space-y-1">
              <p className="text-lg font-bold text-gray-900 dark:text-white">
                {isDragActive ? 'Drop file here' : 'Bulk Upload Customers'}
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Drag and drop your Excel or CSV file here, or click to browse
              </p>
            </div>
            <div className="flex gap-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">
              <span>.XLSX</span>
              <span>.XLS</span>
              <span>.CSV</span>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <a href="/customers_template.csv" download className="text-sm text-telus-purple hover:underline font-medium flex items-center gap-1">
            Download CSV Template
          </a>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
            <thead className="bg-gray-50/50 dark:bg-gray-800/50">
              <tr>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">CFN</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Legal Name</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Address</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Email</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">WBS</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">WBS OTC</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Partners</th>
                <th className="px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-50 dark:divide-gray-700/50">
              {filteredCustomers.map((customer) => (
                <tr key={customer.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                  {editingId === customer.id ? (
                    <>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.cfn || ''} onChange={e => setEditForm({...editForm, cfn: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.legal_name || ''} onChange={e => setEditForm({...editForm, legal_name: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.address || ''} onChange={e => setEditForm({...editForm, address: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.email || ''} onChange={e => setEditForm({...editForm, email: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.wbs || ''} onChange={e => setEditForm({...editForm, wbs: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-1.5 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.wbs_otc || ''} onChange={e => setEditForm({...editForm, wbs_otc: e.target.value})} /></td>
                      <td className="px-6 py-4 whitespace-nowrap">{renderPartnerSelector()}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex gap-2">
                          <button onClick={handleSave} className="text-telus-green hover:text-telus-green/80"><Save className="w-5 h-5" /></button>
                          <button onClick={() => setEditingId(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"><X className="w-5 h-5" /></button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900 dark:text-white">
                        {customer.cfn ? Math.floor(Number(customer.cfn) || 0).toString() : ''}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-700 dark:text-gray-200">{fixEncoding(customer.legal_name)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{fixEncoding(customer.address)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{fixEncoding(customer.email)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-400">{fixEncoding(customer.wbs)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-telus-purple dark:text-purple-400">{fixEncoding(customer.wbs_otc)}</td>
                      <td className="px-6 py-4 whitespace-nowrap">{renderPartnerBadges(customer.partners)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex gap-3">
                          {confirmDelete === customer.id ? (
                            <div className="flex items-center space-x-2 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded-lg border border-red-100 dark:border-red-800">
                              <button onClick={() => handleDelete(customer.id!)} className="text-red-600 dark:text-red-400 font-bold text-[10px] uppercase">Confirm</button>
                              <button onClick={() => setConfirmDelete(null)} className="text-gray-400 dark:text-gray-500 font-bold text-[10px] uppercase">Cancel</button>
                            </div>
                          ) : (
                            <>
                              <button onClick={() => handleEdit(customer)} className="text-telus-purple hover:text-telus-purple/80 transition-colors"><Edit2 className="w-4 h-4" /></button>
                              <button onClick={() => setConfirmDelete(customer.id!)} className="text-red-400 hover:text-red-600 transition-colors"><Trash2 className="w-4 h-4" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-8 w-full max-w-lg shadow-2xl">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">Add New Customer</h2>
            <div className="space-y-4">
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.cfn || ''} onChange={e => setEditForm({...editForm, cfn: e.target.value})} placeholder="CFN" />
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.legal_name || ''} onChange={e => setEditForm({...editForm, legal_name: e.target.value})} placeholder="Legal Name" />
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.address || ''} onChange={e => setEditForm({...editForm, address: e.target.value})} placeholder="Address" />
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.email || ''} onChange={e => setEditForm({...editForm, email: e.target.value})} placeholder="Email" />
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.wbs || ''} onChange={e => setEditForm({...editForm, wbs: e.target.value})} placeholder="WBS" />
              <input type="text" className="border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-telus-purple outline-none text-gray-900 dark:text-white" value={editForm.wbs_otc || ''} onChange={e => setEditForm({...editForm, wbs_otc: e.target.value})} placeholder="WBS OTC" />
              <div>{renderPartnerSelector()}</div>
            </div>
            <div className="flex justify-end gap-4 mt-8">
              <button onClick={() => setIsModalOpen(false)} className="btn-telus-outline">Cancel</button>
              <button onClick={handleSave} className="btn-telus">Save Customer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
