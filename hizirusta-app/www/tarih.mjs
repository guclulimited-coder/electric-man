// Form ve puantaj tarihleri cihazın yerel takvimine aittir; UTC'ye çevrilmez.
export function yerelTarih(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
