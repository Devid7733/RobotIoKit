import { CAMBODIA_PROVINCES } from "@/lib/provinces";

const PHNOM_PENH = "Phnom Penh";

export function isValidProvince(province) {
  return CAMBODIA_PROVINCES.includes(province);
}

export function getDeliveryFee(province = "") {
  return String(province).trim() === PHNOM_PENH ? 1.5 : 2.5;
}
