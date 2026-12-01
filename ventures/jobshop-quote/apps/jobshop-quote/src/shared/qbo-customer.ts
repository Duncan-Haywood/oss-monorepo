// The key a customer's QuickBooks name is remembered under (services/quickbooks-customers.ts): the
// quote's customer company with whitespace collapsed and case folded, so "ACME  Inc" and "Acme Inc"
// are one customer. Shared so the batch card groups quotes by customer exactly as the server does.

export const collapseSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

export const customerKey = (company: string) => collapseSpaces(company).toLowerCase();
