import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, Sparkles, Sprout, UtensilsCrossed } from 'lucide-react'

const ideas = [
  { number: '01', title: 'Your kind of food', detail: 'Tell Genie what you love, what you avoid, and what sounds good today.', icon: Sprout },
  { number: '02', title: 'A little more thoughtful', detail: 'Find a meal that fits your taste, your plans, and your budget.', icon: Sparkles },
  { number: '03', title: 'Always your call', detail: 'Review every detail together before anything is ordered.', icon: UtensilsCrossed },
]

function App() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#fff] text-[#171717]">
      <header className="relative z-10 mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-6 sm:px-10 lg:px-16">
        <a href="/" aria-label="Twiggy Genie home" className="flex items-center gap-3">
          <span className="brand-mark"><Sparkles size={19} strokeWidth={1.7} /></span>
          <span className="font-display text-[19px] font-semibold tracking-[-0.04em]">twiggy<span className="text-[#c9a227]">genie</span></span>
        </a>
        <nav className="flex items-center gap-6 sm:gap-9">
          <a href="#how-it-works" className="hidden text-[13px] font-medium text-neutral-500 transition hover:text-neutral-900 sm:block">How it works</a>
          <a href="#thoughtful-by-design" className="hidden text-[13px] font-medium text-neutral-500 transition hover:text-neutral-900 sm:block">Our approach</a>
          <Link to="/genie" className="rounded-full bg-[#171717] px-5 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#c9a227] hover:text-[#171717]">Meet Genie <ArrowUpRight className="ml-1 inline" size={14} /></Link>
        </nav>
      </header>

      <section id="meet-genie" className="hero-wrap relative mx-auto flex max-w-[1440px] flex-col px-6 pb-20 pt-12 sm:px-10 sm:pt-20 lg:min-h-[670px] lg:flex-row lg:items-center lg:px-16 lg:pt-10">
        <div className="hero-glow" aria-hidden="true" />
        <div className="relative z-10 max-w-[650px] lg:w-[57%]">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#eadfaf] bg-[#fffdf6] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8e7119]">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c9a227] opacity-40" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#c9a227]" /></span>
            A more personal way to order
          </div>
          <h1 className="font-display max-w-[650px] text-[52px] font-medium leading-[1.06] tracking-[-0.055em] sm:text-[68px] lg:text-[76px]">Good food,<br /><span className="gold-italic">good feeling.</span></h1>
          <p className="mt-6 max-w-[420px] text-[15px] leading-[1.8] text-neutral-500 sm:text-[16px]">Meet Genie — a thoughtful food companion who listens to what you like, remembers what matters, and helps the right meal find you.</p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <Link to="/genie" className="group inline-flex items-center gap-3 rounded-full bg-[#c9a227] px-6 py-3.5 text-[13px] font-semibold text-[#171717] shadow-[0_8px_25px_rgba(201,162,39,0.2)] transition hover:-translate-y-0.5 hover:bg-[#d7b23b]">Chat with Genie <ArrowRight size={16} className="transition group-hover:translate-x-1" /></Link>
            <span className="flex items-center gap-2 text-[12px] text-neutral-400"><Clock3 size={14} /> Your preferences, always respected</span>
          </div>
        </div>

        <div className="relative z-10 mt-16 flex min-h-[350px] flex-1 items-center justify-center lg:mt-0 lg:min-h-[510px]">
          <div className="orbit orbit-one" aria-hidden="true" />
          <div className="orbit orbit-two" aria-hidden="true" />
          <div className="meal-card relative w-full max-w-[375px] rounded-[26px] border border-white/80 bg-white p-3 shadow-[0_30px_90px_rgba(59,45,10,0.12)]">
            <div className="food-art relative flex h-[240px] items-center justify-center overflow-hidden rounded-[19px]">
              <div className="food-sun" />
              <div className="plate-shadow" />
              <div className="plate">
                <div className="plate-ring" />
                <div className="rice" />
                <div className="food-bowl"><span className="dish-leaf leaf-one" /><span className="dish-leaf leaf-two" /><span className="dish-leaf leaf-three" /><span className="dish-cube cube-one" /><span className="dish-cube cube-two" /><span className="dish-cube cube-three" /><span className="dish-dot dot-one" /><span className="dish-dot dot-two" /></div>
              </div>
              <div className="art-caption"><Sparkles size={13} /> a good choice, thoughtfully found</div>
            </div>
            <div className="flex items-center justify-between px-3 pb-2 pt-4">
              <div><p className="font-display text-[18px] font-semibold tracking-[-0.03em]">A bowl that feels right</p><p className="mt-1 text-[11px] text-neutral-400">Fresh, balanced, made for you</p></div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fbf7e9] text-[#a3841d]"><Sparkles size={16} /></span>
            </div>
          </div>
          <div className="floating-note note-top"><span className="note-icon"><Sprout size={15} /></span><div><p className="text-[10px] font-semibold text-neutral-800">Made for your preferences</p><p className="mt-0.5 text-[9px] text-neutral-400">Thoughtful by design</p></div></div>
          <div className="floating-note note-bottom"><span className="note-check">✓</span><div><p className="text-[10px] font-semibold text-neutral-800">Always your choice</p><p className="mt-0.5 text-[9px] text-neutral-400">You approve before we order</p></div></div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-16"><div className="h-px bg-[#eeeeeb]" /></div>

      <section id="how-it-works" className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 lg:px-16 lg:py-24">
        <div className="mb-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a3841d]">A better kind of food finding</p><h2 className="font-display mt-3 text-[34px] font-medium tracking-[-0.045em] sm:text-[42px]">It starts with <span className="gold-italic">you.</span></h2></div>
          <p className="max-w-[300px] text-[13px] leading-[1.7] text-neutral-500">No guesswork, no pressure. Just a helpful conversation that gets a little better each time.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {ideas.map(({ number, title, detail, icon: Icon }) => <article key={number} className="idea-card group rounded-[18px] border border-[#eee] bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-[#e4d49c] hover:shadow-[0_15px_40px_rgba(30,25,10,0.05)] sm:p-7"><div className="mb-9 flex items-center justify-between"><span className="text-[11px] font-semibold tracking-[0.12em] text-[#c9a227]">{number}</span><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fbf8ed] text-[#9c7e1b] transition group-hover:bg-[#c9a227] group-hover:text-white"><Icon size={16} strokeWidth={1.7} /></span></div><h3 className="font-display text-[20px] font-semibold tracking-[-0.03em]">{title}</h3><p className="mt-2.5 max-w-[290px] text-[12px] leading-[1.75] text-neutral-500">{detail}</p></article>)}
        </div>
      </section>

      <section id="thoughtful-by-design" className="border-t border-[#eee] bg-[#fcfbf8]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-7 px-6 py-12 sm:flex-row sm:items-center sm:px-10 lg:px-16"><div><p className="font-display text-[21px] tracking-[-0.03em]">Good choices should feel like yours.</p><p className="mt-1.5 text-[12px] text-neutral-500">Genie helps you find the meal. You stay in control.</p></div><a href="#meet-genie" className="flex items-center gap-2 text-[12px] font-semibold text-[#8e7119] transition hover:gap-3">Get to know Genie <ArrowRight size={15} /></a></div>
      </section>

      <footer className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-6 text-[10px] text-neutral-400 sm:px-10 lg:px-16"><a href="/" className="font-display text-[13px] font-semibold tracking-[-0.03em] text-neutral-600">twiggy<span className="text-[#c9a227]">genie</span></a><span>A little magic, a better meal.</span><a href="#meet-genie" aria-label="Back to top" className="flex h-8 w-8 items-center justify-center rounded-full border border-[#eee] transition hover:border-[#c9a227] hover:text-[#a3841d]"><ArrowDown size={13} className="rotate-180" /></a></footer>
    </main>
  )
}

export default App

