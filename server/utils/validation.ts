export const isValidEmail = (email: string) => {
  if (!email) return true;
  // Split by comma, semicolon, or space and validate each email
  const emails = email.split(/[,;\s]+/).map(e => e.trim()).filter(Boolean);
  if (emails.length === 0) return true;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emails.every(e => emailRegex.test(e));
};

export const isNumeric = (val: any) => {
  if (val === null || val === undefined || val === '') return true;
  return !isNaN(parseFloat(val)) && isFinite(val);
};

export const validateCustomer = (c: any) => {
  if (!c.legal_name || String(c.legal_name).trim() === '') throw new Error('Customer Legal Name is required');
  // Relaxing email validation because sheets often contain notes like "Accounts Payable" or "N/A" in the email column
  // if (c.email && !isValidEmail(c.email)) throw new Error(`Invalid email format for customer: ${c.legal_name}`);
  // CFN can be alphanumeric or contain hyphens in some systems, so we remove strict numeric validation
  // if (c.cfn && !isNumeric(c.cfn)) throw new Error(`CFN must be numeric for customer: ${c.legal_name}`);
  return true;
};

export const validatePartner = (p: any) => {
  if (!p.name || String(p.name).trim() === '') throw new Error('Partner Name is required');
  return true;
};

export const validateDbrEntry = (e: any) => {
  if (!e.partner) throw new Error('Partner is required for billing entry');
  if (!e.month || !e.year) throw new Error('Month and Year are required for billing entry');
  if (!e.customer_name) throw new Error('Customer Name is required for billing entry');
  
  const numericFields = ['qty', 'unit_price', 'total', 'qty_2', 'telus_unit_price', 'telus_total'];
  for (const field of numericFields) {
    if (e[field] !== undefined && e[field] !== null && !isNumeric(e[field])) {
      throw new Error(`Field ${field} must be numeric for customer ${e.customer_name}`);
    }
  }
  return true;
};
