// P6 · geometria do adaptador de lugares: o retângulo enviado ao provedor envolve o círculo do território e a
// distância usada no filtro do servidor é a do grande círculo (Haversine).
import { describe, expect, it } from 'vitest';
import { boundingRect, distanceM } from '../../supabase/functions/_shared/geo.ts';

describe('places: geometria', () => {
  it('distância conhecida: Praça da Sé (SP) → Campinas centro ≈ 84 km', () => {
    const d = distanceM(-23.5505, -46.6333, -22.9056, -47.0608);
    expect(d).toBeGreaterThan(82_000);
    expect(d).toBeLessThan(86_000);
    expect(distanceM(-22.9, -47.06, -22.9, -47.06)).toBe(0);
  });

  it('retângulo envolve o círculo: os quatro pontos cardeais a R metros ficam dentro e nas bordas', () => {
    const [lat, lng, r] = [-22.9056, -47.0608, 3000];
    const rect = boundingRect(lat, lng, r);
    expect(distanceM(lat, lng, rect.high.latitude, lng)).toBeGreaterThanOrEqual(r - 15);
    expect(distanceM(lat, lng, rect.high.latitude, lng)).toBeLessThanOrEqual(r + 15);
    expect(distanceM(lat, lng, lat, rect.high.longitude)).toBeGreaterThanOrEqual(r - 15);
    expect(distanceM(lat, lng, lat, rect.low.longitude)).toBeLessThanOrEqual(r + 15);
    expect(rect.low.latitude).toBeLessThan(rect.high.latitude);
    expect(rect.low.longitude).toBeLessThan(rect.high.longitude);
  });

  it('canto do retângulo fica fora do raio (por isso o servidor filtra depois da busca)', () => {
    const rect = boundingRect(-22.9056, -47.0608, 3000);
    expect(distanceM(-22.9056, -47.0608, rect.high.latitude, rect.high.longitude)).toBeGreaterThan(3000);
  });
});
