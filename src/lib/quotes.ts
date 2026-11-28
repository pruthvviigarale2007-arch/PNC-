export interface DailyQuote {
  text: string;
  author: string;
}

const QUOTES: DailyQuote[] = [
  { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", author: "Will Durant" },
  { text: "Discipline equals freedom.", author: "Jocko Willink" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
  { text: "How we spend our days is, of course, how we spend our lives.", author: "Annie Dillard" },
  { text: "Small daily improvements over time lead to stunning results.", author: "Robin Sharma" },
  { text: "He who conquers himself is the mightiest warrior.", author: "Confucius" },
  { text: "Action cures fear; clarity cures hesitation.", author: "PNC Principle" },
  { text: "Stay patient and trust your process. Consistency compounds quietly.", author: "PNC Principle" },
  { text: "Amateurs sit and wait for inspiration; the rest of us just get up and go to work.", author: "Stephen King" },
  { text: "Do today what others won't, so tomorrow you can live how others can't.", author: "Jerry Rice" },
  { text: "No zero days. One meaningful step forward keeps the chain unbroken.", author: "PNC Principle" },
  { text: "Focus on the next right rep, the next deep hour, the next honest page.", author: "PNC Principle" },
];

export function getDailyQuote(date: Date = new Date()): DailyQuote {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  const dayOfYear = Math.floor(diff / 86400000);
  return QUOTES[dayOfYear % QUOTES.length];
}
