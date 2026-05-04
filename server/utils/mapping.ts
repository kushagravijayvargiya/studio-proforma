import db from '../db';

export const applyMappingRules = (item: any, partnerInfo: any, customer: any) => {
  let costType: 'MRC' | 'OTC' | null = null;
  if (item.line_item_description && partnerInfo) {
    const service = db.prepare('SELECT cost_type FROM partner_services WHERE partner_id = ? AND line_item_description = ?').get(partnerInfo.id, item.line_item_description) as any;
    if (service) costType = service.cost_type;
  }
  
  if (!item.mat && partnerInfo) {
    if (costType === 'OTC') item.mat = partnerInfo.mat_code_otc;
    else if (costType === 'MRC') item.mat = partnerInfo.mat_code_mrc;
  }

  if (!item.wbs_code && customer) {
    if (costType === 'OTC') item.wbs_code = customer.wbs_otc;
    else item.wbs_code = customer.wbs;
  }
  return item;
};
