import { DBREntry, PartnerService } from "../types";
import { GoogleGenAI, Type } from "@google/genai";

export const suggestMapping = async (
  entry: DBREntry,
  availableServices: PartnerService[]
): Promise<{ 
  line_item_description: string; 
  cost_type: 'OTC' | 'MRC'; 
  confidence: number;
  reasoning: string;
  wbs_code?: string;
  mat?: string;
}> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  
  const ai = new GoogleGenAI({ apiKey });

  // Need to fetch customers to get WBS codes
  const customersRes = await fetch('/api/customers');
  const customers = await customersRes.json();
  const customer = customers.find((c: any) => c.legal_name === entry.customer_name);

  const prompt = `
    You are a billing expert. I have a billing entry from a Detailed Billing Report (DBR) that needs to be mapped to a standard service from our partner's catalog, and needs WBS and MAT code suggestions.
    
    Entry Details:
    - Description: ${entry.description}
    - Part SKU: ${entry.part_sku}
    - Line Item Description: ${entry.line_item_description}
    - Service Level: ${entry.service_level}
    - Customer: ${entry.customer_name}
    
    Available Partner Services:
    ${availableServices.map(s => `- Description: ${s.line_item_description}, SKU: ${s.sku}, Type: ${s.cost_type}`).join('\n')}
    
    Customer WBS Info:
    - WBS: ${customer?.wbs || 'N/A'}
    - WBS OTC: ${customer?.wbs_otc || 'N/A'}
    
    Task:
    1. Find the best matching service from the catalog.
    2. Suggest a WBS code based on the customer info (use WBS OTC if cost type is OTC, otherwise WBS).
    3. Suggest a MAT code (if applicable based on service).
    
    Provide a confidence score between 0 and 1.
    Provide a brief reasoning for your choice.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            line_item_description: { type: Type.STRING },
            cost_type: { type: Type.STRING, enum: ['OTC', 'MRC'] },
            confidence: { type: Type.NUMBER },
            reasoning: { type: Type.STRING },
            wbs_code: { type: Type.STRING },
            mat: { type: Type.STRING }
          },
          required: ['line_item_description', 'cost_type', 'confidence', 'reasoning']
        }
      }
    });

    if (!response.text) {
      throw new Error("Invalid API response: No text returned");
    }
    
    return JSON.parse(response.text);
  } catch (error) {
    console.error("AI Mapping Error:", error);
    throw error; // Re-throw to be caught by the caller
  }
};
