export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AcademyLesson {
  id: string;
  number: string;
  title: string;
  readingTime: string;
  topic: string;
  summary: string;
  content: string[];
  example: string;
  takeaways: string[];
  quiz: QuizQuestion[];
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'lesson_1',
    number: '01',
    title: 'Budgeting Basics: The Student 50/30/20 Rule',
    readingTime: '4 min',
    topic: 'Pocket Money',
    summary: 'Split your monthly pocket money or stipend so you never run dry in the final week.',
    content: [
      'The 50/30/20 rule is the simplest starting framework for managing money in college or your first job. The moment your allowance, scholarship, or stipend lands, divide it into three intentional buckets.',
      '50% for Needs: Hostel or PG rent, mess food, daily metro/bus commute, essential textbooks, and mobile data recharge.',
      '30% for Wants: Weekend outings, cafeteria coffee, streaming subscriptions, and casual shopping.',
      '20% for Savings: Emergency cash buffer, short-term goals like a laptop upgrade, or starting a small monthly SIP.',
    ],
    example:
      'Rahul receives ₹5,000 every month. Under 50/30/20: ₹2,500 covers mess dues and metro pass, ₹1,500 covers weekend chai and movies, and ₹1,000 moves straight into savings on day one.',
    takeaways: [
      'Pay yourself first: move 20% to savings the day money arrives.',
      'Track small daily leaks: two ₹25 teas a day quietly reach ₹1,500 per month.',
      'Keep your daily spending UPI account separate from your savings jar.',
    ],
    quiz: [
      {
        question: 'If you receive ₹6,000 monthly pocket money, how much goes into savings under 50/30/20?',
        options: ['₹600', '₹1,200', '₹1,800', '₹3,000'],
        correctIndex: 1,
        explanation: '20% of ₹6,000 equals ₹1,200.',
      },
      {
        question: 'Which category does your essential mobile data recharge belong to?',
        options: ['Wants', 'Needs', 'Savings', 'Speculation'],
        correctIndex: 1,
        explanation: 'Reliable internet and calling are essential for coursework, payments, and safety.',
      },
    ],
  },
  {
    id: 'lesson_2',
    number: '02',
    title: 'Needs vs. Wants: The Canteen Reality Check',
    readingTime: '3 min',
    topic: 'Mindful Spending',
    summary: 'Spot impulse triggers before late-night delivery orders drain your weekly budget.',
    content: [
      'A Need protects your health, studies, or basic daily routine (mess food, medicine, commute, notes). A Want improves comfort or delivers quick entertainment (late-night pizza, branded sneakers, extra cafe runs).',
      'Hostel and PG life blurs this boundary fast. Ordering delivery because mess dal feels repetitive is natural—just budget it inside Wants instead of letting it eat into tuition or rent.',
    ],
    example:
      'Priya almost bought ₹2,400 wireless earbuds during a midnight sale. Applying the 24-Hour Rule cooled the impulse—she kept her working earphones and hit her semester trip goal two weeks early.',
    takeaways: [
      'Apply the 24-Hour Rule before any unplanned spend over ₹500.',
      'Separate genuine hunger from boredom or stress cravings.',
      'Schedule planned treats guilt-free so your budget stays sustainable.',
    ],
    quiz: [
      {
        question: 'What is the 24-Hour Rule primarily designed to curb?',
        options: ['Bank charges', 'Impulse purchases', 'UPI failures', 'Late assignments'],
        correctIndex: 1,
        explanation: 'A cooling-off period separates genuine need from short-lived emotional impulse.',
      },
    ],
  },
  {
    id: 'lesson_3',
    number: '03',
    title: 'Emergency Funds for Students & Freshers',
    readingTime: '4 min',
    topic: 'Safety Net',
    summary: 'Build an untouchable ₹3,000–₹10,000 buffer before investing a single rupee.',
    content: [
      'Unexpected costs arrive during exams: a shattered phone screen, doctor visits, a dead laptop charger, or urgent project printing. Without a buffer, you either borrow from friends or swipe high-interest credit.',
      'Start tiny: ₹200 saved per week builds ₹1,000 in five weeks. For full-time freshers, grow this gradually toward 3–6 months of core living expenses parked in a liquid savings account or sweep-in FD.',
    ],
    example:
      'Amit built a ₹3,500 emergency jar over one semester. When his laptop adapter burned out before finals, he replaced it immediately for ₹1,800 with zero panic.',
    takeaways: [
      'Students: aim for ₹3,000 to ₹5,000 first; freshers: aim for 3 months of expenses.',
      'Tap it only for genuine medical, repair, or urgent academic shocks.',
      'Top it back up before resuming discretionary splurges.',
    ],
    quiz: [
      {
        question: 'Which scenario justifies using your emergency fund?',
        options: ['Weekend festival sale', 'Concert tickets', 'Sudden fever needing doctor & meds', 'New café launch'],
        correctIndex: 2,
        explanation: 'Medical emergencies are unpredictable necessities; sales and events are planned wants.',
      },
    ],
  },
  {
    id: 'lesson_4',
    number: '04',
    title: 'Inflation: The Invisible Purchasing-Power Tax',
    readingTime: '3 min',
    topic: 'Macroeconomics',
    summary: 'See why idle cash buys less every year across India and how to defend against it.',
    content: [
      'Inflation is the gradual rise in everyday prices. In India, retail inflation historically averages around 5%–7% annually.',
      'If a plate of campus Maggi costs ₹40 in year one, at 6% inflation it approaches ₹50 by graduation. Cash kept idle at 2.7% savings interest loses real purchasing power each year.',
    ],
    example:
      'Ten years ago a cutting chai cost ₹5; today it costs ₹12–₹15. That silent compounding price rise is inflation.',
    takeaways: [
      'Idle cash quietly loses buying power year after year.',
      'Compare your return minus inflation (real return), not just the headline rate.',
      'Long-term growth assets help beat inflation over 5+ year horizons.',
    ],
    quiz: [
      {
        question: 'If inflation is 6% and your savings account pays 3%, what happens to real purchasing power?',
        options: ['Gains 3%', 'Loses roughly 3%', 'Stays identical', 'Doubles'],
        correctIndex: 1,
        explanation: 'Real return ≈ 3% nominal interest − 6% inflation = −3% purchasing power.',
      },
    ],
  },
  {
    id: 'lesson_5',
    number: '05',
    title: 'Simple vs. Compound Interest',
    readingTime: '5 min',
    topic: 'Wealth Building',
    summary: 'Discover why starting early at age 19 beats investing twice as much at age 29.',
    content: [
      'Simple Interest pays returns only on your original principal: SI = (P × R × T) / 100.',
      'Compound Interest pays returns on your principal plus all prior accumulated interest: A = P × (1 + r/n)^(nt). Over decades, the curve bends sharply upward—making time your greatest multiplier.',
    ],
    example:
      'Invest ₹10,000 once at 12% per year for 30 years: Simple Interest gives ₹46,000. Compound Interest grows it to nearly ₹3,00,000—over 6.5× more from the exact same deposit.',
    takeaways: [
      'Simple interest grows in a straight line; compounding accelerates exponentially.',
      'Compounding works both ways—it rewards SIPs and punishes unpaid credit card debt.',
      'Starting small in college builds the habit while time does the heavy lifting.',
    ],
    quiz: [
      {
        question: 'What powers compound interest past simple interest over time?',
        options: ['Tax waivers', 'Returns earned on previously accumulated returns', 'Zero risk', 'Bank bonuses'],
        correctIndex: 1,
        explanation: 'Interest-on-interest expands the earning base every single compounding cycle.',
      },
    ],
  },
  {
    id: 'lesson_6',
    number: '06',
    title: 'Saving vs. Investing',
    readingTime: '4 min',
    topic: 'Wealth Strategy',
    summary: 'Match every goal to the right bucket based on time horizon and risk.',
    content: [
      'Saving prioritizes safety and instant liquidity for goals under 1–3 years (tuition, laptop, travel, emergency buffer).',
      'Investing deploys capital into equities, index funds, or gold for 5+ year wealth creation, accepting short-term swings in exchange for inflation-beating growth.',
    ],
    example:
      'Semester fees due in two months belong in a savings account or short FD. Money earmarked for a house down payment in eight years belongs in diversified growth funds.',
    takeaways: [
      'Never gamble next month’s rent or tuition in volatile stocks.',
      'Save for certainty and short horizons; invest for long-term growth.',
      'Match instrument volatility to the exact year you need the cash.',
    ],
    quiz: [
      {
        question: 'Where should college tuition due in 2 months be parked?',
        options: ['Volatile crypto', 'Small-cap stocks', 'Safe bank savings or short FD', 'Options trading'],
        correctIndex: 2,
        explanation: 'Near-term obligations demand capital preservation and guaranteed liquidity.',
      },
    ],
  },
  {
    id: 'lesson_7',
    number: '07',
    title: 'Mutual Funds & Index Funds Demystified',
    readingTime: '5 min',
    topic: 'Investing',
    summary: 'Own a slice of India’s top 50 businesses for as little as ₹100 with low fees.',
    content: [
      'Mutual funds pool capital from many investors to own a diversified basket of stocks or bonds overseen by regulated AMCs.',
      'A NIFTY 50 Index Fund passively mirrors India’s 50 largest listed companies. Because it doesn’t pay teams to guess winners, its annual Expense Ratio stays ultra-low (around 0.1%–0.2%).',
    ],
    example:
      'Buying one share of every NIFTY 50 company individually costs lakhs. One index fund unit lets you diversify across all 50 starting at ₹100–₹500.',
    takeaways: [
      'Diversification cushions the blow if any single company stumbles.',
      'Prefer low-cost Direct Plans over commission-heavy Regular Plans.',
      'Check the Expense Ratio before selecting any fund.',
    ],
    quiz: [
      {
        question: 'Why do NIFTY 50 Index Funds typically charge lower fees than active funds?',
        options: ['RBI subsidy', 'Automated benchmark tracking avoids expensive stock picking', 'Once-a-year trading', 'Student discount'],
        correctIndex: 1,
        explanation: 'Passive replication dramatically lowers research and management overhead.',
      },
    ],
  },
  {
    id: 'lesson_8',
    number: '08',
    title: 'SIP: The Discipline Engine',
    readingTime: '4 min',
    topic: 'Investing Habit',
    summary: 'How rupee cost averaging turns ₹500 a month into a lifelong wealth habit.',
    content: [
      'A Systematic Investment Plan (SIP) automatically invests a fixed rupee amount on the same date every month.',
      'Rupee Cost Averaging works naturally in your favor: high markets buy fewer units; market dips buy more units—smoothing your average cost without trying to predict headlines.',
    ],
    example:
      'A ₹500/month SIP started in year one puts in ₹24,000 over four years. At an illustrative 12% annualized return, it grows past ₹31,000 by graduation day.',
    takeaways: [
      'Consistency beats trying to time exact market bottoms.',
      'Automate your SIP date right after allowance or salary credit.',
      'Never panic-stop SIPs purely because of a temporary market dip.',
    ],
    quiz: [
      {
        question: 'What is the core behavioral advantage of an automated SIP?',
        options: ['Guaranteed 50% return', 'Removes emotional timing and builds consistent habit', 'No KYC needed', 'Risk-free principal'],
        correctIndex: 1,
        explanation: 'Automation prevents greed buying at peaks and fear selling during dips.',
      },
    ],
  },
  {
    id: 'lesson_9',
    number: '09',
    title: 'Equity Markets: Becoming a Part-Owner',
    readingTime: '5 min',
    topic: 'Stocks',
    summary: 'Understand shares, dividends, market volatility, and why business fundamentals matter.',
    content: [
      'Buying an equity share makes you a fractional owner of an operating company. Returns come from capital appreciation (share price growing with earnings) and dividends (cash profits shared with owners).',
      'Daily prices swing on earnings, interest rates, sentiment, and news—so focus on long-term revenue and cash flows rather than anonymous chat-group tips.',
    ],
    example:
      'Owning 10 shares purchased at ₹500 that rise to ₹650 increases your equity holding value by ₹1,500 (before taxes and brokerage).',
    takeaways: [
      'Stocks are ownership stakes in real businesses, not lottery tickets.',
      'Ignore unsolicited Telegram, WhatsApp, or social-media stock tips.',
      'Practice position sizing and discipline in the Paper Trading Lab first.',
    ],
    quiz: [
      {
        question: 'What does buying a share of an Indian listed company make you?',
        options: ['A lender to the bank', 'A fractional owner of the company', 'An employee', 'A tax collector'],
        correctIndex: 1,
        explanation: 'Equity shares represent proportional ownership in the corporation.',
      },
    ],
  },
  {
    id: 'lesson_10',
    number: '10',
    title: 'Credit Scores & CIBIL: Your Financial Reputation',
    readingTime: '4 min',
    topic: 'Credit Health',
    summary: 'Decode the 300–900 score before applying for cards, rentals, or education loans.',
    content: [
      'Your CIBIL score (300–900) measures how reliably you repay borrowed funds. Indian banks reserve the sharpest loan rates for scores of 750+.',
      'Payment history carries the biggest weight (always pay 100% of total due, never just minimum due), followed by keeping credit utilization below 30% of your limit.',
    ],
    example:
      'A co-applicant parent with an 810 CIBIL score often receives 0.5% lower education loan interest—potentially saving tens of thousands over a 7-year repayment.',
    takeaways: [
      'Aim to stay above 750 once you open your first credit line.',
      'Never pay only "Minimum Amount Due" on credit cards.',
      'Checking your own credit report counts as a soft check and never drops your score.',
    ],
    quiz: [
      {
        question: 'Which credit score range do Indian banks broadly treat as strong?',
        options: ['350+', '500+', '750+', '900 only'],
        correctIndex: 2,
        explanation: '750+ signals strong repayment discipline to lenders.',
      },
    ],
  },
  {
    id: 'lesson_11',
    number: '11',
    title: 'Debt Traps & Predatory Instant Loan Apps',
    readingTime: '4 min',
    topic: 'Scam Warning',
    summary: 'Recognize toxic BNPL habits and unlicensed lending apps targeting campuses.',
    content: [
      'Unverified apps advertising "₹5,000 in 2 minutes, no CIBIL" frequently hide steep processing fees and 36%–100%+ annualized costs, while demanding invasive access to contacts and photos.',
      'Even legitimate Buy Now Pay Later plans create silent habit debt when stacked across multiple apps—one missed due date adds penalties and dents a fresh credit profile.',
    ],
    example:
      'A quick ₹3,000 weekend loan from an unlicensed app can balloon past ₹7,000 in weeks through rollover fees and intimidation.',
    takeaways: [
      'Only borrow from RBI-registered banks or regulated NBFCs.',
      'Never grant contacts or photo-gallery permissions to finance apps.',
      'Treat BNPL bills as real debt due from this month’s budget.',
    ],
    quiz: [
      {
        question: 'How do you check whether an Indian lending app is legitimate?',
        options: ['Instagram followers', 'Verify its RBI-registered bank or NBFC partner', 'Promises of 0% interest', 'Telegram stars'],
        correctIndex: 1,
        explanation: 'Legitimate lenders in India operate under RBI banking or NBFC licensing.',
      },
    ],
  },
  {
    id: 'lesson_12',
    number: '12',
    title: 'Education Loans: Moratorium & Section 80E',
    readingTime: '6 min',
    topic: 'Loans',
    summary: 'Understand how interest accrues during college and how Section 80E works in repayment.',
    content: [
      'The moratorium is your study period plus typically 6–12 months before mandatory EMIs start. Crucially, interest still accrues throughout college—either simple or compounded depending on your bank.',
      'Voluntarily paying simple interest during the moratorium stops it from compounding into a larger principal at graduation, and several public-sector banks grant an interest-rate concession for doing so.',
      'Section 80E (Old Tax Regime): Eligible interest paid on education loans for higher studies may be deducted for up to 8 years starting from the first repayment year. Always confirm eligibility with your bank or a Chartered Accountant.',
    ],
    example:
      'Use our Wealth Lab Loan Estimator to compare paying ₹0 vs. ₹2,500/month during college on a ₹6,00,000 loan—and see total interest saved instantly.',
    takeaways: [
      'Interest accumulates during moratorium unless serviced voluntarily.',
      'Explore government interest-subsidy eligibility (such as CSIS) before borrowing.',
      'Verify Old vs. New Tax Regime benefits with a qualified CA.',
    ],
    quiz: [
      {
        question: 'Under Section 80E, which portion of education loan repayment may be deductible?',
        options: ['Only principal', 'Only interest paid (up to 8 years)', 'Both up to ₹1.5L', 'None'],
        correctIndex: 1,
        explanation: 'Section 80E covers eligible interest payments for up to 8 assessment years.',
      },
    ],
  },
  {
    id: 'lesson_13',
    number: '13',
    title: 'Spotting UPI & Campus Financial Scams',
    readingTime: '4 min',
    topic: 'Safety & Cyber',
    summary: 'Spot collect-request fraud, fake Telegram tasks, and recruitment schemes fast.',
    content: [
      'UPI Receive Fraud: Scammers send a Collect Request claiming it will credit cash. Iron rule: you NEVER enter your UPI PIN to receive money.',
      'Prepaid Task Scams: "Like videos for ₹50 each"—they pay ₹200 once to build trust, then demand ₹5,000 deposits to unlock bigger payouts before vanishing.',
      'MLM / Pyramid Traps: Any campus pitch requiring an upfront entry fee plus recruiting roommates should be avoided immediately.',
    ],
    example:
      'An online buyer asked Sneha to enter her UPI PIN to "accept" a ₹500 advance for an old textbook. She closed the request immediately and avoided losing ₹500.',
    takeaways: [
      'Enter your UPI PIN strictly when sending money OUT of your bank.',
      'Legitimate internships or jobs never ask for upfront security deposits.',
      'Never share OTPs, CVVs, or screen-sharing access during payment calls.',
    ],
    quiz: [
      {
        question: 'When must you enter your UPI PIN?',
        options: ['Only to authorize an outgoing payment', 'To receive money', 'To claim cashback', 'To view your IFSC code'],
        correctIndex: 0,
        explanation: 'A UPI PIN is solely for authorizing debits leaving your account.',
      },
    ],
  },
  {
    id: 'lesson_14',
    number: '14',
    title: 'Freelancing, Stipends & Your First ITR',
    readingTime: '4 min',
    topic: 'Tax & Career',
    summary: 'Claim back TDS deducted on internships or freelance gigs by filing your first return.',
    content: [
      'Clients and companies frequently deduct 10% TDS (e.g., under Sec 194J) on freelance invoices or professional stipends.',
      'If your total annual income falls below the taxable threshold, filing an Income Tax Return (ITR) lets you reclaim 100% of that deducted TDS back into your bank account.',
    ],
    example:
      'Siddharth billed ₹80,000 in freelance web work; ₹8,000 was withheld as TDS. He reconciled Form 26AS/AIS, filed his ITR, and received the full ₹8,000 refund.',
    takeaways: [
      'Save invoices, payment proofs, and Form 16/16A certificates.',
      'Check your AIS and Form 26AS before filing.',
      'Filing early builds clean formal income proof for future visas and loans.',
    ],
    quiz: [
      {
        question: 'How do you reclaim excess 10% TDS withheld from an internship stipend?',
        options: ['Ask your bank teller', 'File an Income Tax Return (ITR)', 'TDS is non-refundable', 'Close your PAN card'],
        correctIndex: 1,
        explanation: 'The Income Tax Department refunds excess TDS after processing your ITR.',
      },
    ],
  },
];
