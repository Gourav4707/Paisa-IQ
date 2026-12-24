export interface SimulatedAsset {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  changePct: number;
  description: string;
  history: { day: string; price: number }[];
}

// Simulated static educational prices — NOT live NSE/BSE market data.
export const SIMULATED_ASSETS: SimulatedAsset[] = [
  {
    symbol: 'NIFTYBEES',
    name: 'Nippon India Nifty 50 ETF',
    sector: 'Index ETF',
    price: 268.4,
    changePct: 0.84,
    description: 'Tracks India’s top 50 listed companies with ultra-low expense ratio.',
    history: [
      { day: 'D-6', price: 261.2 },
      { day: 'D-5', price: 262.8 },
      { day: 'D-4', price: 260.9 },
      { day: 'D-3', price: 264.1 },
      { day: 'D-2', price: 265.7 },
      { day: 'D-1', price: 266.2 },
      { day: 'Now', price: 268.4 },
    ],
  },
  {
    symbol: 'GOLDBEES',
    name: 'Nippon India Gold ETF',
    sector: 'Gold ETF',
    price: 64.9,
    changePct: 0.46,
    description: 'Paper gold exposure often used to hedge inflation and equity swings.',
    history: [
      { day: 'D-6', price: 63.1 },
      { day: 'D-5', price: 63.4 },
      { day: 'D-4', price: 63.8 },
      { day: 'D-3', price: 64.0 },
      { day: 'D-2', price: 64.2 },
      { day: 'D-1', price: 64.6 },
      { day: 'Now', price: 64.9 },
    ],
  },
  {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Ltd.',
    sector: 'Banking',
    price: 1742.5,
    changePct: 1.12,
    description: 'India’s largest private sector lender with broad retail banking reach.',
    history: [
      { day: 'D-6', price: 1698.0 },
      { day: 'D-5', price: 1705.5 },
      { day: 'D-4', price: 1712.0 },
      { day: 'D-3', price: 1709.4 },
      { day: 'D-2', price: 1721.8 },
      { day: 'D-1', price: 1723.2 },
      { day: 'Now', price: 1742.5 },
    ],
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    sector: 'IT Services',
    price: 4128.0,
    changePct: -0.42,
    description: 'Global enterprise technology consulting and software services leader.',
    history: [
      { day: 'D-6', price: 4170.0 },
      { day: 'D-5', price: 4158.0 },
      { day: 'D-4', price: 4166.5 },
      { day: 'D-3', price: 4149.0 },
      { day: 'D-2', price: 4135.0 },
      { day: 'D-1', price: 4145.4 },
      { day: 'Now', price: 4128.0 },
    ],
  },
  {
    symbol: 'INFY',
    name: 'Infosys Ltd.',
    sector: 'IT Services',
    price: 1894.6,
    changePct: 0.65,
    description: 'Digital transformation and cloud consulting giant headquartered in Bengaluru.',
    history: [
      { day: 'D-6', price: 1848.0 },
      { day: 'D-5', price: 1859.2 },
      { day: 'D-4', price: 1872.0 },
      { day: 'D-3', price: 1865.5 },
      { day: 'D-2', price: 1878.0 },
      { day: 'D-1', price: 1882.4 },
      { day: 'Now', price: 1894.6 },
    ],
  },
  {
    symbol: 'RELIANCE',
    name: 'Reliance Industries Ltd.',
    sector: 'Conglomerate',
    price: 1296.2,
    changePct: -0.28,
    description: 'Diversified energy, Jio telecom, and national retail conglomerate.',
    history: [
      { day: 'D-6', price: 1312.0 },
      { day: 'D-5', price: 1308.5 },
      { day: 'D-4', price: 1301.0 },
      { day: 'D-3', price: 1305.4 },
      { day: 'D-2', price: 1298.6 },
      { day: 'D-1', price: 1299.8 },
      { day: 'Now', price: 1296.2 },
    ],
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Ltd.',
    sector: 'Automotive',
    price: 892.3,
    changePct: 1.94,
    description: 'Major Indian passenger EV, commercial vehicle, and luxury automaker.',
    history: [
      { day: 'D-6', price: 856.0 },
      { day: 'D-5', price: 862.5 },
      { day: 'D-4', price: 869.0 },
      { day: 'D-3', price: 864.2 },
      { day: 'D-2', price: 874.1 },
      { day: 'D-1', price: 875.3 },
      { day: 'Now', price: 892.3 },
    ],
  },
  {
    symbol: 'ITC',
    name: 'ITC Ltd.',
    sector: 'FMCG',
    price: 478.1,
    changePct: 0.31,
    description: 'Consumer staples, packaged foods, hotels, and dividend-focused blue chip.',
    history: [
      { day: 'D-6', price: 471.0 },
      { day: 'D-5', price: 472.8 },
      { day: 'D-4', price: 474.0 },
      { day: 'D-3', price: 473.5 },
      { day: 'D-2', price: 475.9 },
      { day: 'D-1', price: 476.6 },
      { day: 'Now', price: 478.1 },
    ],
  },
];

export const ASSET_MAP = new Map<string, SimulatedAsset>(
  SIMULATED_ASSETS.map((a) => [a.symbol, a]),
);
