export const fetchMonths = async () => {
  try {
    const res = await fetch('/api/dbr/months');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error fetching months:', error);
    return [];
  }
};

export const fetchPartners = async () => {
  try {
    const res = await fetch('/api/partners');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error fetching partners:', error);
    return [];
  }
};

export const fetchCustomers = async () => {
  try {
    const res = await fetch('/api/customers');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error fetching customers:', error);
    return [];
  }
};
