// Line icons of the menu, drawn for this app.
import type { ReactNode } from 'react';

const Svg = ({ children }: { children: ReactNode }) => (
  <svg className="hg-ic" viewBox="0 0 24 24" aria-hidden>
    {children}
  </svg>
);
export const IcHome = () => <Svg><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></Svg>;
export const IcClock = () => <Svg><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></Svg>;
export const IcPay = () => <Svg><path d="M3 6h18v12H3zM6.500 10v4M17.500 10v4" /><circle cx="12" cy="12" r="2.500" /></Svg>;
export const IcShop = () => <Svg><path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM10 20v-5h4v5" /></Svg>;
export const IcPeople = () => <Svg><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 010 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500" /></Svg>;
export const IcUpload = () => <Svg><path d="M12 15V4M8 8l4-4 4 4M4 15v5h16v-5" /></Svg>;
export const IcBook = () => <Svg><path d="M5 3h14v18H5zM9 12l2.200 2.200L15.500 10" /></Svg>;
export const IcMessage = () => <Svg><path d="M4 5h16v11h-8l-4.500 4v-4H4zM8 9h8M8 12h5" /></Svg>;
export const IcSet = () => <Svg><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></Svg>;
export const IcSearch = () => <Svg><circle cx="11" cy="11" r="6.500" /><path d="M16 16l4.500 4.500" /></Svg>;
export const IcAsk = () => <Svg><path d="M4 5h16v11h-8l-4.500 4v-4H4zM12 7.500l.9 2.100 2.100.9-2.100.9-.9 2.100-.9-2.100-2.100-.9 2.100-.9z" /></Svg>;
export const IcSpark = () => <Svg><path d="M10 4l1.900 5.100L17 11l-5.100 1.900L10 18l-1.900-5.100L3 11l5.100-1.900zM18.500 3v4M16.500 5h4M18.500 16v4M16.500 18h4" /></Svg>;
export const IcSend = () => <Svg><path d="M20.500 3.500L10 14M20.500 3.500L14 20.500 10 14l-6.500-4z" /></Svg>;
export const IcMic = () => <Svg><path d="M12 3.500a3 3 0 013 3V11a3 3 0 01-6 0V6.500a3 3 0 013-3zM5.500 11a6.500 6.500 0 0013 0M12 17.500v3.500" /></Svg>;
export const IcStop = () => <Svg><rect x="6.500" y="6.500" width="11" height="11" rx="2" /></Svg>;
export const IcDrop = () => <Svg><path d="M3.500 6.500l6 6 4-4 7 8M20.500 11v5.500H15" /></Svg>;
export const IcMenu = () => <Svg><path d="M4 7h16M4 12h16M4 17h10" /></Svg>;
export const IcFold = () => <Svg><path d="M4 5h16v14H4zM9.500 5v14M15.500 9.500L13 12l2.500 2.500" /></Svg>;
export const IcUnfold = () => <Svg><path d="M4 5h16v14H4zM9.500 5v14M13 9.500l2.500 2.500-2.500 2.500" /></Svg>;
export const IcSun = () => <Svg><circle cx="12" cy="12" r="4" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></Svg>;
export const IcMoon = () => <Svg><path d="M20 14.500A8.500 8.500 0 119.500 4a7 7 0 0010.500 10.500z" /></Svg>;
export const IcUser = () => <Svg><circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c.8-4.200 3.600-6.500 7.500-6.500s6.700 2.300 7.500 6.500" /></Svg>;
export const IcDown = () => (
  <svg className="hg-ic hg-ch" viewBox="0 0 24 24" aria-hidden>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
