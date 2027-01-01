type PerformanceCardProps = {
  percent: number; // share of tasks completed, 0..100
  done: number;
  open: number;
  overdue: number;
};

export default function PerformanceCard({
  percent,
  done,
  open,
  overdue,
}: PerformanceCardProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className="bg-[#EEE7FA] border border-[#DDD5EE] rounded-2xl shadow-sm">
      <div className="flex items-center justify-between px-6 py-5">
        <h2 className="text-[#151C27] font-bold text-[18px]">Performance</h2>
      </div>

      <div className="px-6 pb-6">
        <p className="text-[#6B7280] text-[13px] mb-4">
          How much of your task list is done.
        </p>

        <div className="w-full">
          <div className="w-full h-3 bg-[#E9DEF5] rounded-full overflow-hidden">
            <div
              className="bg-[#7C3AED] h-full rounded-full"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <div className="flex justify-between text-[12px] text-[#6B7280] font-normal mt-3">
            <span>Progress</span>
            <span className="font-semibold text-[#151C27]">{clamped}%</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="bg-white border border-[#E7E1F2] rounded-xl px-3 py-3">
            <div className="text-[#6B7280] text-[12px]">Done</div>
            <div className="text-[#151C27] font-bold">{done}</div>
          </div>
          <div className="bg-white border border-[#E7E1F2] rounded-xl px-3 py-3">
            <div className="text-[#6B7280] text-[12px]">Open</div>
            <div className="text-[#151C27] font-bold">{open}</div>
          </div>
          <div className="bg-white border border-[#E7E1F2] rounded-xl px-3 py-3">
            <div className="text-[#6B7280] text-[12px]">Overdue</div>
            <div
              className={`font-bold ${overdue > 0 ? "text-[#B91C1C]" : "text-[#151C27]"}`}
            >
              {overdue}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
