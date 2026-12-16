export default function ApplicationLoading() {
  return (
    <main aria-label="Loading page" aria-busy="true" className="mx-auto w-full max-w-[1500px] space-y-6 px-5 py-8 sm:px-8 lg:px-10">
      <div className="h-7 w-44 rounded-md bg-[#e9e5dc]" />
      <div className="h-12 w-2/3 max-w-xl rounded-lg bg-[#e9e5dc]" />
      <div className="h-4 w-full max-w-2xl rounded bg-[#efede7]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 rounded-xl border border-[#e9e5dc] bg-white" />)}
      </div>
      <div className="h-72 rounded-2xl border border-[#e9e5dc] bg-white" />
    </main>
  );
}
