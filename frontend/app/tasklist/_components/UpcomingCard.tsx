export type UpcomingItem = {
  id: string;
  title: string;
  subtitle: string;
  due: Date;
};

const BADGES = [
  "bg-[#FCA5A5] text-[#B91C1C]",
  "bg-[#E9D5FF] text-[#6B21A8]",
  "bg-[#BAE6FD] text-[#0369A1]",
];

export default function UpcomingCard({ items }: { items: UpcomingItem[] }) {
  return (
    <div className="bg-[#EEE7FA] border border-[#DDD5EE] rounded-2xl shadow-sm px-6 py-6">
      <h3 className="text-[#151C27] font-bold text-[18px]">Upcoming</h3>
      <div className="mt-5 space-y-4">
        {items.length === 0 && (
          <p className="text-[#6B7280] text-[14px]">No upcoming deadlines.</p>
        )}
        {items.map((item, i) => (
          <div key={item.id} className="flex items-center gap-4">
            <div
              className={`w-16 h-16 shrink-0 rounded-2xl flex flex-col items-center justify-center font-bold ${BADGES[i % BADGES.length]}`}
            >
              <div className="text-[12px]">
                {item.due.toLocaleString("en-US", { month: "short" }).toUpperCase()}
              </div>
              <div className="text-[20px] leading-none">{item.due.getDate()}</div>
            </div>
            <div className="min-w-0">
              <div className="text-[#151C27] font-semibold truncate">{item.title}</div>
              <div className="text-[#6B7280] text-[13px]">{item.subtitle}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
