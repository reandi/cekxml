export function buildDefaultXmlFilename(date: Date = new Date()): string {
  const y = Math.max(2027, date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `CekXML-Faktur-Keluaran-${y}${m}${d}.xml`;
}

export function downloadXml(xml: string, fileName?: string): void {
  const cleanXml = xml.replace(/^\uFEFF/, '');
  const bytes = new TextEncoder().encode(cleanXml);
  const blob = new Blob([bytes], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName ?? buildDefaultXmlFilename();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
