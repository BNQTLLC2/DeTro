// Người thuê chỉ thấy các đợt thu thuộc thời gian họ ở và đã tới ngày (không thấy kỳ cũ, kỳ chưa tới).
import { describe, expect, it } from "vitest";
import { billingEndISO, isBeforeMoveIn, isPeriodReached, tenantView } from "@/lib/format";

describe("isBeforeMoveIn: đợt thu thuộc thời gian trước khi người thuê vào ở", () => {
  // Vào ở 01/11/2026, chốt số ngày 1 (như Phòng 101)
  it("kỳ chốt đúng ngày vào ở là số ban đầu của người mới nên là kỳ cũ", () => {
    expect(billingEndISO("2026-11", 1)).toBe("2026-11-01");
    expect(isBeforeMoveIn("2026-11", "2026-11-01", 1, "other")).toBe(true); // tháng 10/2026
    expect(isBeforeMoveIn("2026-10", "2026-11-01", 1, "other")).toBe(true);
    expect(isBeforeMoveIn("2026-12", "2026-11-01", 1, "other")).toBe(false); // tháng 11/2026
  });

  it("tiền trọ: ngày thu vào hoặc trước ngày vào ở là cũ", () => {
    expect(isBeforeMoveIn("2026-11", "2026-11-01", 1, "rent")).toBe(true);
    expect(isBeforeMoveIn("2026-12", "2026-11-01", 1, "rent")).toBe(false);
  });

  it("kỳ chứa ngày vào ở (chốt số sau ngày vào ở) vẫn hiện", () => {
    // Vào ở 15/11, chốt ngày 20: kỳ 21/10 – 20/11 chứa ngày vào ở
    expect(isBeforeMoveIn("2026-11", "2026-11-15", 20, "other")).toBe(false);
    expect(isBeforeMoveIn("2026-10", "2026-11-15", 20, "other")).toBe(true);
  });

  it("phòng chưa có ngày vào ở thì không ẩn gì", () => {
    expect(isBeforeMoveIn("2020-01", "", 1, "other")).toBe(false);
    expect(isBeforeMoveIn("2020-01", "", 1, "rent")).toBe(false);
  });
});

describe("isPeriodReached: đợt thu đã tới ngày chưa", () => {
  it("tiền trọ hiện từ ngày thu", () => {
    // kỳ 2027-02 (thuê 01/01 – 31/01) thu trước, ngày 01/01/2027
    expect(isPeriodReached("2027-02", "2026-11-01", 1, "rent", "2026-12-20")).toBe(false);
    expect(isPeriodReached("2027-02", "2026-11-01", 1, "rent", "2026-12-31")).toBe(false);
    expect(isPeriodReached("2027-02", "2026-11-01", 1, "rent", "2027-01-01")).toBe(true);
    // phòng thu 3 tháng: kỳ 2026-12 (thuê 01/11 – 31/01) thu ngày 01/11/2026
    expect(isPeriodReached("2026-12", "2026-11-01", 1, "rent", "2026-11-01", 3)).toBe(true);
    expect(isPeriodReached("2026-12", "2026-11-01", 1, "rent", "2026-10-31", 3)).toBe(false);
  });

  it("chi phí khác hiện từ tháng chốt số của kỳ", () => {
    expect(isPeriodReached("2027-01", "2026-11-01", 1, "other", "2026-12-20")).toBe(false); // tháng 12/2026 chưa chốt
    expect(isPeriodReached("2026-12", "2026-11-01", 1, "other", "2026-12-20")).toBe(true);
    expect(isPeriodReached("2027-01", "2026-11-01", 1, "other", "2027-01-01")).toBe(true);
  });
});

describe("tenantView", () => {
  const inv = (period: string, published: boolean, rent_published: boolean) => ({ period, published, rent_published, rent: 1 });

  it("đúng tình huống Phòng 101: ẩn tháng 10/2026 và tháng 1/2027, giữ tháng 11/2026", () => {
    const room = { move_in_date: "2026-11-01", billing_day: 1 };
    const today = "2026-12-20";
    expect(tenantView(room, inv("2026-11", true, false), today)).toBeNull(); // tháng 10/2026, trước ngày vào ở
    expect(tenantView(room, inv("2027-01", true, false), today)).toBeNull(); // tháng 12/2026, chưa tới
    expect(tenantView(room, inv("2027-02", false, true), today)).toBeNull(); // thu 01/01/2027, chưa tới
    expect(tenantView({ ...room, rent_cycle: 3 }, inv("2026-12", false, true), today)).not.toBeNull(); // thu 3 tháng: thu 01/11/2026
    expect(tenantView(room, inv("2026-12", true, false), today)).toMatchObject({ published: true, rent_published: false });
  });

  it("ẩn từng đợt riêng: tiền trọ chưa tới ngày thu nhưng chi phí khác đã tới", () => {
    const room = { move_in_date: "2026-11-15", billing_day: 15 };
    // Tiền trọ thu ngay ngày vào ở (15/11), điện nước của kỳ 2026-12 chỉ hiện từ tháng chốt số
    expect(tenantView(room, inv("2026-12", true, true), "2026-11-14")).toBeNull();
    expect(tenantView(room, inv("2026-12", true, true), "2026-11-20")).toMatchObject({ published: false, rent_published: true });
    expect(tenantView(room, inv("2026-12", true, true), "2026-12-01")).toMatchObject({ published: true, rent_published: true });
  });

  it("phòng thu 3 tháng: kỳ không phải kỳ thu thì không hiện tiền trọ cũ đã công bố", () => {
    const room = { move_in_date: "2026-11-15", billing_day: 15, rent_cycle: 3 };
    // thu 15/11/2026 cho 15/11 – 14/02 là khóa 2026-12; các khóa khác không phải kỳ thu
    expect(tenantView(room, inv("2026-12", false, true), "2026-12-24")).not.toBeNull();
    expect(tenantView(room, inv("2027-01", false, true), "2026-12-24")).toBeNull();
    expect(tenantView(room, inv("2027-02", false, true), "2026-12-24")).toBeNull();
    expect(tenantView(room, inv("2027-03", false, true), "2026-12-24")).toBeNull(); // kỳ kế tiếp thu 15/02/2027, chưa tới
  });

  it("không công bố đợt nào thì không có gì để thấy", () => {
    expect(tenantView({ move_in_date: "", billing_day: 1 }, inv("2026-12", false, false), "2026-12-20")).toBeNull();
  });

  it("phòng chưa có ngày vào ở: chỉ lọc kỳ chưa tới", () => {
    const room = { move_in_date: "", billing_day: 1 };
    expect(tenantView(room, inv("2020-01", true, false), "2026-12-20")).not.toBeNull();
    expect(tenantView(room, inv("2027-01", true, false), "2026-12-20")).toBeNull();
  });
});
