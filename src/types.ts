export interface PartnerService {
  id?: number;
  partner_id?: number;
  line_item_description?: string;
  service_name?: string;
  sku?: string;
  cost_type: 'OTC' | 'MRC';
}

export interface Partner {
  id?: number;
  name: string;
  mat_code_otc: string;
  mat_code_mrc: string;
  services: PartnerService[];
}

export interface Customer {
  id: number;
  cfn: string;
  legal_name: string;
  address: string;
  postal_code: string;
  country: string;
  email: string;
  hardcopy: string;
  partners?: string;
  wbs?: string;
  wbs_otc?: string;
}

export interface DBREntry {
  id?: number;
  month?: string;
  year?: string;
  fg_sow_po: string;
  period_month: string;
  csv_year: string;
  invoice_number: string;
  customer_name: string;
  description: string;
  part_sku: string;
  qty: number;
  unit_price: number;
  total: number;
  notes: string;
  approval_date: string;
  mat: string;
  car: string;
  legal_name: string;
  service_level: string;
  line_item_description: string;
  qty_2: number;
  telus_unit_price: number;
  telus_total: number;
  wbs_code: string;
  wbs?: string;
  wbs_otc?: string;
}
