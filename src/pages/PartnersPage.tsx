import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Edit2, Trash2, Save, X, Building2, Upload, Loader2 } from 'lucide-react';
import { Partner, PartnerService } from '../types';
import toast from 'react-hot-toast';
import { useDropzone } from 'react-dropzone';
import CustomDropdown from '../components/CustomDropdown';

export default function PartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [currentPartner, setCurrentPartner] = useState<Partial<Partner>>({});
  const [services, setServices] = useState<PartnerService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchPartners();
  }, []);

  const fetchPartners = async () => {
    try {
      const response = await fetch('/api/partners');
      if (!response.ok) throw new Error('Failed to fetch partners');
      const data = await response.json();
      setPartners(Array.isArray(data) ? data : []);
    } catch (err) {
      setError('Failed to load partners');
      setPartners([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!currentPartner.name || !currentPartner.mat_code_otc || !currentPartner.mat_code_mrc) {
      toast.error('Please fill in all required partner fields');
      return;
    }

    const loadingToast = toast.loading('Saving partner...');
    try {
      const payload = {
        ...currentPartner,
        services
      };

      const url = currentPartner.id ? `/api/partners/${currentPartner.id}` : '/api/partners';
      const method = currentPartner.id ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to save partner');
      }

      await fetchPartners();
      setIsEditing(false);
      setCurrentPartner({});
      setServices([]);
      toast.success('Partner saved successfully.', { id: loadingToast });
    } catch (err: any) {
      console.error('Save error:', err);
      toast.error(err.message || 'Failed to save partner.', { id: loadingToast });
    }
  };

  const handleDelete = async (id: number) => {
    const loadingToast = toast.loading('Deleting partner...');
    try {
      const res = await fetch(`/api/partners/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete partner');
      await fetchPartners();
      toast.success('Partner deleted successfully.', { id: loadingToast });
    } catch (err) {
      console.error('Delete error:', err);
      toast.error('Failed to delete partner.', { id: loadingToast });
    }
    setConfirmDelete(null);
  };

  const addService = () => {
    setServices([...services, { service_name: '', sku: '', cost_type: 'MRC', line_item_description: '' }]);
  };

  const updateService = (index: number, field: keyof PartnerService, value: string) => {
    const newServices = [...services];
    newServices[index] = { ...newServices[index], [field]: value };
    setServices(newServices);
  };

  const removeService = (index: number) => {
    setServices(services.filter((_, i) => i !== index));
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        let csv = event.target?.result as string;
        
        try {
          csv = decodeURIComponent(escape(csv));
        } catch (e) {}

        const lines = csv.split('\n');
        const newServices: PartnerService[] = [];
        let skipped = 0;

        const startIndex = lines[0].toLowerCase().includes('service') ? 1 : 0;

        for (let i = startIndex; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          const parts = line.split(',').map(p => p.trim().replace(/^"|"$/g, ''));
          
          if (parts.length >= 2) {
            let serviceName, sku, costTypeRaw;
            
            if (parts.length === 2) {
              sku = parts[0];
              serviceName = parts[0];
              costTypeRaw = parts[1].toUpperCase();
            } else {
              serviceName = parts[0];
              sku = parts[1];
              costTypeRaw = parts[2].toUpperCase();
            }
            
            const costType = (costTypeRaw === 'OTC' || costTypeRaw === 'MRC') 
              ? costTypeRaw 
              : 'MRC';
              
            if (sku || serviceName) {
              newServices.push({
                service_name: serviceName || sku,
                sku: sku || serviceName,
                cost_type: costType,
                line_item_description: serviceName || sku
              });
            } else {
              skipped++;
            }
          } else {
            skipped++;
          }
        }

        if (newServices.length > 0) {
          setServices([...services, ...newServices]);
          if (skipped > 0) {
            toast.success(`Successfully added ${newServices.length} services. Skipped ${skipped} invalid rows.`);
          } else {
            toast.success(`Successfully added ${newServices.length} services.`);
          }
        } else {
          toast.error('No valid services found in the CSV.');
        }
      } catch (err) {
        toast.error('Error parsing CSV file.');
      }
    };
    reader.readAsText(file);
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      processFile(acceptedFiles[0]);
    }
  }, [services]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'text/csv': ['.csv'] },
    multiple: false
  });

  const openEditModal = (partner?: Partner) => {
    if (partner) {
      setCurrentPartner(partner);
      setServices(partner.services || []);
    } else {
      setCurrentPartner({ name: '', mat_code_otc: '', mat_code_mrc: '' });
      setServices([]);
    }
    setIsEditing(true);
  };

  if (loading) return <div className="p-8">Loading...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-telus-purple">Partners Management</h1>
          <p className="text-sm text-gray-500 font-medium">Configure partner MAT codes and service mappings</p>
        </div>
        <button
          onClick={() => openEditModal()}
          className="btn-telus"
        >
          <Plus className="w-4 h-4" />
          Add Partner
        </button>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 p-4 rounded-r-xl">
          <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {partners.map((partner) => (
          <div key={partner.id} className="glass-card group hover:shadow-lg transition-all duration-300 overflow-hidden">
            <div className="px-6 py-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-telus-purple/10 dark:bg-telus-purple/20 rounded-xl text-telus-purple">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">{partner.name}</h3>
                </div>
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  {confirmDelete === partner.id ? (
                    <div className="flex items-center space-x-2 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded-lg border border-red-100 dark:border-red-800">
                      <button onClick={() => handleDelete(partner.id!)} className="text-red-600 dark:text-red-400 font-bold text-[10px] uppercase">Confirm</button>
                      <button onClick={() => setConfirmDelete(null)} className="text-gray-400 dark:text-gray-500 font-bold text-[10px] uppercase">Cancel</button>
                    </div>
                  ) : (
                    <>
                      <button onClick={() => openEditModal(partner)} className="p-2 text-gray-400 hover:text-telus-purple hover:bg-telus-purple/10 dark:hover:bg-telus-purple/20 rounded-lg transition-all">
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button onClick={() => setConfirmDelete(partner.id!)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-700">
                    <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">MAT (OTC)</span>
                    <span className="text-sm font-mono font-bold text-telus-purple">{partner.mat_code_otc}</span>
                  </div>
                  <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-700">
                    <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">MAT (MRC)</span>
                    <span className="text-sm font-mono font-bold text-telus-purple">{partner.mat_code_mrc}</span>
                  </div>
                </div>
                <div className="pt-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-500">Configured Services</span>
                  <span className="px-3 py-1 bg-telus-green/10 dark:bg-telus-green/20 text-telus-green text-xs font-bold rounded-full">
                    {partner.services?.length || 0}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {isEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-telus-purple/20 dark:bg-telus-purple/40 backdrop-blur-sm transition-opacity" onClick={() => setIsEditing(false)}></div>
          
          <div className="relative bg-white dark:bg-gray-800 rounded-3xl text-left overflow-hidden shadow-2xl transform transition-all sm:max-w-2xl sm:w-full max-h-[90vh] flex flex-col border border-white/20 dark:border-gray-700">
            <div className="px-8 pt-8 pb-6 overflow-y-auto flex-1">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-2xl font-bold text-telus-purple">
                    {currentPartner.id ? 'Edit Partner' : 'Add Partner'}
                  </h3>
                  <p className="text-sm text-gray-500 font-medium">Configure partner details and service mappings</p>
                </div>
                <button onClick={() => setIsEditing(false)} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-xl transition-all">
                  <X className="h-6 w-6" />
                </button>
              </div>
                
                <div className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Partner Name</label>
                    <input
                      type="text"
                      value={currentPartner.name || ''}
                      onChange={(e) => setCurrentPartner({ ...currentPartner, name: e.target.value })}
                      className="w-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-telus-purple outline-none transition-all text-gray-700 dark:text-gray-200 font-medium"
                      placeholder="e.g. PIICOMM"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">MAT Code (OTC)</label>
                      <input
                        type="text"
                        value={currentPartner.mat_code_otc || ''}
                        onChange={(e) => setCurrentPartner({ ...currentPartner, mat_code_otc: e.target.value })}
                        className="w-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-telus-purple outline-none transition-all font-mono text-telus-purple"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">MAT Code (MRC)</label>
                      <input
                        type="text"
                        value={currentPartner.mat_code_mrc || ''}
                        onChange={(e) => setCurrentPartner({ ...currentPartner, mat_code_mrc: e.target.value })}
                        className="w-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-telus-purple outline-none transition-all font-mono text-telus-purple"
                      />
                    </div>
                  </div>

                  <div className="mt-8">
                    <div className="flex justify-between items-center mb-4">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">Services Mapping</h4>
                      <button
                        type="button"
                        onClick={addService}
                        className="btn-telus !py-1.5 !px-3 !text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Service
                      </button>
                    </div>

                    <div>
                      <div 
                        {...getRootProps()} 
                        className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all duration-200 mb-2 ${
                          isDragActive ? 'border-telus-purple bg-telus-purple/5' : 'border-gray-200 dark:border-gray-700 hover:border-telus-purple dark:hover:border-telus-purple hover:bg-gray-50 dark:hover:bg-gray-700/50'
                        }`}
                      >
                        <input {...getInputProps()} />
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <Upload className={`w-8 h-8 ${isDragActive ? 'text-telus-purple' : 'text-gray-300'}`} />
                          <div className="text-xs text-gray-500">
                            {isDragActive ? (
                              <span className="font-bold text-telus-purple uppercase tracking-wider">Drop CSV here</span>
                            ) : (
                              <>
                                <span className="font-bold text-telus-purple uppercase tracking-wider">Upload CSV</span>
                                <span className="block mt-1">Format: SKU, Cost Type (OTC/MRC)</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end mb-6">
                        <a href="/partners_template.csv" download className="text-xs text-telus-purple hover:underline font-medium flex items-center gap-1">
                          Download CSV Template
                        </a>
                      </div>
                    </div>
                    
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                      {services.map((service, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-700 group">
                          <input
                            type="text"
                            value={service.sku || service.service_name || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const newServices = [...services];
                              newServices[index] = { ...newServices[index], sku: val, service_name: val };
                              setServices(newServices);
                            }}
                            placeholder="Part/SKU"
                            className="flex-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg py-2 px-3 focus:ring-2 focus:ring-telus-purple outline-none text-sm transition-all text-gray-900 dark:text-white"
                          />
                          <CustomDropdown
                            options={[{ value: 'MRC', label: 'MRC' }, { value: 'OTC', label: 'OTC' }]}
                            value={service.cost_type}
                            onChange={val => updateService(index, 'cost_type', val as 'OTC' | 'MRC')}
                            placeholder="Select Type"
                          />
                          <button
                            onClick={() => removeService(index)}
                            className="text-gray-300 hover:text-red-500 p-1.5 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      {services.length === 0 && (
                        <div className="text-center py-8 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
                          <p className="text-sm text-gray-400 font-medium italic">No services added yet.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50/50 dark:bg-gray-800/50 px-8 py-6 flex flex-col sm:flex-row-reverse gap-3 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={handleSave}
                  className="btn-telus !px-8"
                >
                  <Save className="h-4 w-4" />
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="btn-telus-outline !px-8"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
      )}
    </div>
  );
}
