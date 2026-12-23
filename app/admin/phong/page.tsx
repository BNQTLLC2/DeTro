import Link from "next/link";
import { moneyD } from "@/lib/format";
import { listRooms } from "@/lib/queries";

export const metadata = { title: "Quản lý phòng" };

/** Giá gọn cho ô nhỏ: 4.000.000 -> "4tr", 3.500.000 -> "3,5tr"; số lẻ khác thì ghi đủ để khỏi làm tròn sai. */
function shortMoney(n: number): string {
  if (n >= 1_000_000 && n % 100_000 === 0) return `${String(n / 1_000_000).replace(".", ",")}tr`;
  return moneyD(n);
}

export default async function RoomsPage() {
  const rooms = await listRooms();
  const occupied = rooms.filter((r) => !r.is_vacant).length;

  // Tầng = chữ số đầu của số phòng 3 chữ số (101 -> Tầng 1). Phòng tên khác xếp vào "Khác".
  const byFloor = new Map<string, typeof rooms>();
  for (const r of rooms) {
    const m = r.name.trim().match(/(\d)\d{2}$/);
    const label = m ? `Tầng ${m[1]}` : "Khác";
    byFloor.set(label, [...(byFloor.get(label) ?? []), r]);
  }
  const floors = [...byFloor.entries()]
    .sort(([a], [b]) => (a === "Khác" ? 1 : b === "Khác" ? -1 : a.localeCompare(b)))
    .map(([label, rs]) => ({ label, rooms: rs }));

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-lg font-semibold">Quản lý phòng</h1>
        <p className="text-sm text-muted">
          {occupied}/{rooms.length} phòng đang thuê
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {floors.map((f) => {
          const used = f.rooms.filter((r) => !r.is_vacant).length;
          return (
            <section key={f.label} className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-bold">{f.label}</h2>
                <span className="text-xs text-muted">
                  {used}/{f.rooms.length} đang thuê
                </span>
                <span className="h-px flex-1 bg-line" />
              </div>
              {/* Mỗi tầng một lưới 3 cột: ô vuông nhỏ gồm số phòng, người thuê, giá và số người */}
              <ul className="grid grid-cols-3 gap-2">
                {f.rooms.map((r) => (
                  <li key={r.id} className="min-w-0">
                    <Link
                      href={`/admin/phong/${r.id}`}
                      className={`relative flex min-h-[104px] flex-col gap-0.5 rounded-2xl border px-2.5 pb-2.5 pt-2.5 no-underline transition-colors hover:border-accent ${
                        r.is_vacant ? "border-dashed border-line bg-transparent" : "border-line bg-surface"
                      }`}
                    >
                      <span
                        className={`absolute right-2.5 top-3 size-2.5 rounded-full ${r.is_vacant ? "bg-warn" : "bg-ok"}`}
                        aria-hidden="true"
                      />
                      <span className="block break-words pr-4 text-[22px] font-extrabold leading-tight">
                        {r.name.trim().replace(/^Phòng\s*/i, "")}
                      </span>
                      {r.is_vacant ? (
                        <span className="block text-sm font-semibold text-warn">Trống</span>
                      ) : (
                        <>
                          <span className="sr-only">Đang thuê</span>
                          <span className={`block break-words text-[13px] font-semibold leading-snug ${r.tenant_name ? "" : "text-muted"}`}>
                            {r.tenant_name || "Chưa có tên"}
                          </span>
                          <span className="block break-words text-xs leading-snug text-muted">
                            {r.rent > 0 ? shortMoney(r.rent) : "Chưa có giá"}
                            {r.rent_cycle > 1 ? ` · ${r.rent_cycle} tháng` : ""}
                            {" · "}
                            {r.occupants} người
                          </span>
                        </>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}
