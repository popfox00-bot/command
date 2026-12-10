// Law School → 1L Study: the content (read-only; your progress is kept apart, so updating this never touches it).
// Introductory overviews in plain English, not exhaustive doctrine, and not legal advice. Rules are stated as the
// general, majority positions taught in 1L courses; where states differ it says so. Cases are named only where the
// name and holding are well known; anything worth double-checking is marked VERIFY.
//
// A module: { id, title, group ('orientation' | 'core' | 'skills'), icon, overview, concepts: [[term, explanation]],
// cards: [[front, back]] (their ids are `${module}:${index}`, so add new cards at the end), quiz: [{ q, choices,
// answer (index), why }], tasks: [text] }.

export const GROUPS = [['orientation', 'How law school works'], ['core', '1L core subjects'], ['skills', 'Skills']];

export const MODULES = [
  {
    id: 'orientation', title: 'How Law School Works', group: 'orientation', icon: '🏛️',
    overview: 'First year runs on three things: reading appellate cases to pull out the rules (the case method), being questioned about them in class (the Socratic method), and one exam at the end that decides most of your grade. You learn the law by working out rules from cases, then show what you know by applying those rules to new facts on the exam. Grades are usually curved, and 1L grades carry extra weight because they are what employers and journals see first.',
    concepts: [
      ['Case method', 'You read judicial opinions (mostly appellate) and extract the rule each one applies, how the court reasoned, and why the facts mattered. Casebooks are collections of these opinions, edited, with notes and questions.'],
      ['Socratic method and cold calls', 'The professor calls on a student, often without warning, and questions them about a case: the facts, the holding, then "what if the facts were different?" The point is to test the rule\'s edges, not to embarrass you. Preparing a short brief of each case makes cold calls manageable.'],
      ['The final exam', 'Most 1L courses grade on a single final, often a few hours long. Typical questions are long fact patterns ("issue spotters") where you find the legal issues and analyze them. Some exams add multiple choice or short essays.'],
      ['The curve', 'Many schools require grades in 1L courses to fit a set distribution, so you are graded relative to classmates. Schools differ, so check your school\'s grading policy.'],
      ['Why 1L grades matter', 'They are the main record you have when applying for 2L summer jobs (recruiting for which often starts early, sometimes in the first summer or before 2L), for journals, and for some clerkships and scholarships.'],
      ['Outlining', 'An outline is your own organized summary of a course: the rules, their elements, exceptions and the cases that illustrate them, arranged by topic. Building it week by week through the semester, rather than at the end, is how most students study for finals.'],
      ['IRAC', 'Issue, Rule, Application, Conclusion: a way to organize an exam answer. State the issue the facts raise, the rule that governs it, apply the rule to these facts (arguing both sides where it\'s close), then conclude. Most of the points are in the Application.'],
      ['2L and 3L', 'After first year you choose most courses (electives), and can take clinics (real clients, supervised), externships (work at a court, agency or organization for credit), join a journal (often through a write-on competition), and do moot court (appellate advocacy competitions).'],
    ],
    cards: [
      ['Case method', 'Learning law by reading judicial opinions and extracting the rule, the reasoning, and the facts that mattered.'],
      ['Socratic method', 'Teaching by questioning: the professor questions a student about a case and tests the rule with changed facts.'],
      ['Cold call', 'Being called on in class without volunteering, usually to explain a case.'],
      ['Issue spotter', 'An exam question with a long fact pattern; you find the legal issues and analyze each.'],
      ['IRAC', 'Issue, Rule, Application, Conclusion: a structure for analyzing a legal problem.'],
      ['Outline', 'Your own organized summary of a course\'s rules, elements, exceptions and key cases, built through the semester.'],
      ['Casebook', 'A course textbook made of edited judicial opinions, with notes and questions.'],
      ['Holding', 'The court\'s answer to the legal question in front of it, applied to the facts of the case.'],
      ['Dicta', 'Statements in an opinion not necessary to decide the case; persuasive, but not binding.'],
      ['Write-on competition', 'A writing exercise (often editing and a short paper) students complete to join a journal.'],
      ['Clinic', 'A course where students represent real clients under faculty supervision.'],
      ['Moot court', 'Appellate advocacy competitions: students write a brief and argue it before judges.'],
    ],
    quiz: [
      { q: 'On an issue-spotter exam, where are most points usually earned?', choices: ['Restating the facts', 'Stating the rule word for word', 'Applying the rule to the facts, including counterarguments', 'A long conclusion'], answer: 2, why: 'Professors mostly reward analysis: using the facts to argue how the rule applies, including the other side where the question is close.' },
      { q: 'What does the "R" in IRAC stand for?', choices: ['Reasoning', 'Rule', 'Remedy', 'Review'], answer: 1, why: 'Issue, Rule, Application, Conclusion.' },
      { q: 'Which statement about dicta is right?', choices: ['It is the binding part of an opinion', 'It is not necessary to the decision and is not binding', 'It is the dissent', 'It is the procedural history'], answer: 1, why: 'Dicta are remarks not needed to decide the case. They can persuade, but later courts are not bound by them.' },
      { q: 'When is the best time to build a course outline?', choices: ['The night before the exam', 'Only after the semester ends', 'Steadily through the semester', 'Never: use a commercial outline instead'], answer: 2, why: 'Building it week by week means you understand and organize each topic while it\'s fresh; commercial outlines can help, but making your own is where much of the learning happens.' },
      { q: 'What is a clinic?', choices: ['A first-year required course', 'A course where students represent real clients under supervision', 'A bar exam prep course', 'A moot court competition'], answer: 1, why: 'Clinics give 2Ls and 3Ls practical experience with real clients, supervised by faculty.' },
      { q: 'Why does preparing a short brief of each case help with cold calls?', choices: ['Professors collect briefs', 'It has the facts, issue, holding and reasoning ready to explain', 'It replaces reading the case', 'It counts toward your grade'], answer: 1, why: 'A brief puts what you\'ll be asked about (facts, issue, holding, reasoning) in one place.' },
    ],
    tasks: [
      'Find your school\'s grading policy (is there a mandatory curve for 1L courses?) and note it in Readiness.',
      'Write a one-paragraph IRAC answer: Issue: is a promise to give a gift enforceable? Use the rule that a contract generally needs consideration.',
    ],
  },
  {
    id: 'ip', title: 'The IP Path', group: 'orientation', icon: '💡',
    overview: 'Intellectual property law covers patents (inventions), copyright (creative works), trademarks (brand names and logos that identify a source) and trade secrets, plus the transactional work of licensing and technology deals. You can build toward IP from 2L on: an IP survey course, then patent, copyright and trademark law, and often a tech or licensing transactions course. One thing is different about patent prosecution: to represent clients before the U.S. Patent and Trademark Office (USPTO) in getting patents, you must pass the USPTO\'s registration exam (the "patent bar"), and to sit for it you need a qualifying technical background, generally science or engineering. Patent litigation, copyright, trademark and transactional IP work do not require the patent bar.',
    concepts: [
      ['Patent', 'A limited-term right to exclude others from making, using or selling an invention. To be patentable, an invention must be patent-eligible subject matter, new (novel), non-obvious and useful, and the application must describe it adequately. Utility patents generally last 20 years from filing.'],
      ['Copyright', 'Protects original works of authorship fixed in a tangible medium (writing, music, art, software code, film). It protects expression, not ideas or facts. Fair use is a defense for some uses, like commentary, criticism and parody, weighed on four statutory factors.'],
      ['Trademark', 'A word, logo or other sign that identifies the source of goods or services. Protection comes from use in commerce; federal registration adds benefits. The central question in infringement is likelihood of confusion.'],
      ['Trade secret', 'Valuable business information kept secret through reasonable efforts (a formula, a customer list). Protection lasts as long as the secret does.'],
      ['Patent prosecution vs. litigation', 'Prosecution is getting patents granted at the USPTO (drafting and arguing applications); it requires USPTO registration. Litigation is suing or defending over patents in court; it doesn\'t require the patent bar, though a technical background helps.'],
      ['Licensing and tech transactions', 'Drafting and negotiating agreements that let others use IP (licenses), and IP terms in deals: software, data, joint development, acquisitions.'],
    ],
    cards: [
      ['Four main types of IP', 'Patents, copyrights, trademarks and trade secrets.'],
      ['Patent requirements', 'Eligible subject matter, novelty, non-obviousness, utility, and an adequate written description.'],
      ['What copyright protects', 'Original expression fixed in a tangible medium: not ideas, facts or methods.'],
      ['Trademark infringement test', 'Likelihood of confusion about the source of goods or services.'],
      ['Patent bar', 'The USPTO registration exam required to prosecute patents; a qualifying technical background is needed to sit for it.'],
      ['Fair use factors', 'Purpose and character of the use; nature of the work; amount used; effect on the market for the original.'],
      ['Trade secret', 'Valuable information kept secret with reasonable efforts; protected as long as it stays secret.'],
      ['Utility patent term', 'Generally 20 years from the filing date.'],
    ],
    quiz: [
      { q: 'Which IP work requires passing the USPTO patent bar?', choices: ['Copyright litigation', 'Trademark registration', 'Patent prosecution', 'Software licensing'], answer: 2, why: 'Representing applicants before the USPTO in patent matters requires registration, and so the patent bar. The others don\'t.' },
      { q: 'Copyright protects…', choices: ['Ideas', 'Facts', 'Original expression fixed in a tangible medium', 'Brand names'], answer: 2, why: 'Copyright covers expression, not the ideas or facts behind it. Brand names are trademark territory.' },
      { q: 'The core question in trademark infringement is…', choices: ['Novelty', 'Likelihood of confusion', 'Fair use', 'Originality'], answer: 1, why: 'Trademark law protects consumers from confusion about who makes or stands behind goods and services.' },
      { q: 'Which is NOT a patentability requirement?', choices: ['Novelty', 'Non-obviousness', 'Registration with the Copyright Office', 'Utility'], answer: 2, why: 'Patents come from the USPTO. The Copyright Office registers copyrights.' },
      { q: 'How long does trade secret protection last?', choices: ['20 years', 'Life of the author plus 70 years', 'As long as the information stays secret', '10 years, renewable'], answer: 2, why: 'There\'s no fixed term: protection ends when the secret is lost (for example, made public).' },
    ],
    tasks: [
      'Look up whether each school you\'re admitted to has an IP or tech law program, clinic or journal, and add it to the comparison notes in Tracker.',
      'Write two sentences explaining the difference between patent prosecution and patent litigation, as if to a friend.',
    ],
  },
  {
    id: 'contracts', title: 'Contracts', group: 'core', icon: '📝',
    overview: 'Contracts is about which promises the law will enforce and what happens when they\'re broken. A contract is formed by an offer, an acceptance and consideration (a bargained-for exchange). Even then, defenses can make a contract unenforceable. If a party breaks it (breach), the usual remedy is money damages that put the other party where they would have been if the contract had been performed. Sales of goods are governed by Article 2 of the Uniform Commercial Code (UCC); most other contracts by the common law.',
    concepts: [
      ['Offer', 'A manifestation of willingness to enter a bargain, made so that the other person is justified in understanding that their assent will close the deal. Advertisements are usually not offers.'],
      ['Acceptance', 'Assent to the offer\'s terms in the way the offer invites. At common law, a reply that changes the terms is a rejection and counteroffer (the "mirror image rule"); UCC 2-207 relaxes this for goods.'],
      ['Consideration', 'Something bargained for and given in exchange for a promise: a return promise or a performance. A promise to make a gift lacks it. Promissory estoppel can enforce a promise without consideration when it was reasonably relied on.'],
      ['Defenses', 'Reasons a formed contract can\'t be enforced: lack of capacity, duress, undue influence, misrepresentation, mistake, unconscionability, illegality, and the Statute of Frauds (some contracts must be in a signed writing).'],
      ['Breach', 'Failing to perform when performance is due. A material breach lets the other party suspend performance and sue; a minor one gives only damages.'],
      ['Expectation damages', 'The usual remedy: money to put the injured party where performance would have left them. Damages must be reasonably foreseeable (Hadley v. Baxendale), reasonably certain, and are reduced by what could have been avoided (mitigation).'],
      ['Other remedies', 'Reliance damages (out-of-pocket costs), restitution (the value of a benefit given), and specific performance (an order to perform), used when money isn\'t adequate, as with land or unique goods.'],
    ],
    cards: [
      ['Three elements of contract formation', 'Offer, acceptance, consideration.'],
      ['Mirror image rule', 'At common law, an acceptance must match the offer exactly; changed terms make it a counteroffer.'],
      ['Consideration', 'A bargained-for exchange: a promise or performance given in return for a promise.'],
      ['Promissory estoppel', 'A promise can be enforced without consideration when the promisor should expect reliance, it is relied on, and injustice can only be avoided by enforcing it.'],
      ['Statute of Frauds', 'Certain contracts (e.g., for land, goods of $500+ under the UCC, those not performable within a year) must be evidenced by a signed writing.'],
      ['Expectation damages', 'Money that puts the injured party where they\'d be if the contract had been performed.'],
      ['Hadley v. Baxendale (1854)', 'Damages for breach are limited to those reasonably foreseeable when the contract was made.'],
      ['Mitigation', 'The injured party can\'t recover losses they could reasonably have avoided.'],
      ['Specific performance', 'A court order to perform; used when money damages are inadequate (land, unique goods).'],
      ['UCC Article 2', 'Governs contracts for the sale of goods.'],
      ['Material breach', 'A breach serious enough to excuse the other party\'s performance and allow suit for total breach.'],
      ['Unconscionability', 'A defense for terms so unfair, often with an unfair bargaining process, that a court won\'t enforce them.'],
    ],
    quiz: [
      { q: 'A replies to B\'s offer: "I accept, but delivery must be Friday instead of Monday." Under the common law mirror image rule, A\'s reply is…', choices: ['An acceptance', 'A rejection and counteroffer', 'A revocation', 'An option contract'], answer: 1, why: 'Changing a term means the reply doesn\'t mirror the offer, so it rejects it and makes a new offer.' },
      { q: 'An uncle promises his niece $1,000 as a birthday gift, then doesn\'t pay. Without more, the promise is…', choices: ['Enforceable: it was a clear promise', 'Unenforceable: there was no consideration', 'Enforceable under the UCC', 'Void for illegality'], answer: 1, why: 'A gift promise isn\'t bargained for. (Reasonable reliance could change that under promissory estoppel.)' },
      { q: 'Which law governs a contract to buy a used car from a dealer?', choices: ['Common law', 'UCC Article 2', 'The Restatement of Torts', 'The Statute of Frauds alone'], answer: 1, why: 'A car is a good, so UCC Article 2 applies.' },
      { q: 'The usual remedy for breach of contract is…', choices: ['Punitive damages', 'Expectation damages', 'Specific performance', 'Rescission in every case'], answer: 1, why: 'Contract damages aim to give the benefit of the bargain. Punitive damages are generally not available for breach alone.' },
      { q: 'Hadley v. Baxendale is known for limiting damages to losses that were…', choices: ['Certain', 'Mitigated', 'Reasonably foreseeable when the contract was made', 'Caused intentionally'], answer: 2, why: 'Consequential losses must have been foreseeable to both parties at contracting.' },
      { q: 'A seller breaches a contract to sell a specific house. The buyer\'s most likely remedy besides damages is…', choices: ['Specific performance', 'Restitution only', 'Punitive damages', 'Nothing'], answer: 0, why: 'Land is treated as unique, so courts commonly order specific performance.' },
    ],
    tasks: [
      'Write an IRAC paragraph: a store\'s newspaper ad says "TVs $99 while supplies last." A customer shows up; the store refuses. Is there a contract? (Hint: are ads usually offers?)',
      'List the three remedies other than expectation damages, with one example each.',
    ],
  },
  {
    id: 'torts', title: 'Torts', group: 'core', icon: '⚠️',
    overview: 'Torts are civil wrongs, other than breach of contract, for which the law gives a remedy, usually money damages. The course covers intentional torts (like battery and false imprisonment), negligence (the biggest part: failing to use reasonable care), and strict liability (liability without fault, for abnormally dangerous activities and, in many cases, defective products).',
    concepts: [
      ['Intentional torts', 'Battery (intentional harmful or offensive contact), assault (intentionally causing apprehension of imminent contact), false imprisonment (intentional confinement), intentional infliction of emotional distress (extreme and outrageous conduct causing severe distress), and trespass to land and chattels, and conversion.'],
      ['Intent', 'Acting with the purpose of causing the result, or knowing with substantial certainty that it will follow. Transferred intent: intent toward one person can carry over to another who\'s harmed.'],
      ['Negligence', 'Four elements: duty, breach (failing to act as a reasonable person would), causation (both actual cause, "but for," and proximate cause, the harm being a foreseeable kind), and damages.'],
      ['Proximate cause', 'Limits liability to harms within the scope of the risk the defendant created. Palsgraf v. Long Island Railroad (1928) is the classic case on duty and foreseeability.'],
      ['Defenses to negligence', 'Contributory negligence (the old, harsh rule barring any recovery, kept in a few jurisdictions) has mostly given way to comparative negligence, which reduces damages by the plaintiff\'s share of fault. Assumption of risk is another defense.'],
      ['Strict liability', 'Liability without fault: for abnormally dangerous activities (like blasting) and for wild animals.'],
      ['Products liability', 'Sellers can be liable for products with a manufacturing defect, design defect, or inadequate warnings. Many claims are brought in strict liability as well as negligence.'],
    ],
    cards: [
      ['Four elements of negligence', 'Duty, breach, causation (actual and proximate), damages.'],
      ['Battery', 'Intentionally causing a harmful or offensive contact with another person.'],
      ['Assault', 'Intentionally causing reasonable apprehension of an imminent harmful or offensive contact.'],
      ['False imprisonment', 'Intentionally confining someone within boundaries, where they know of it or are harmed by it.'],
      ['Transferred intent', 'Intent to commit a tort against one person carries over when it harms another.'],
      ['Actual cause', '"But for" the defendant\'s conduct, the harm wouldn\'t have happened.'],
      ['Proximate cause', 'The harm is of a foreseeable kind, within the scope of the risk the conduct created.'],
      ['Reasonable person standard', 'Breach is judged by what a reasonably careful person would have done in the circumstances.'],
      ['Comparative negligence', 'The plaintiff\'s damages are reduced by their own percentage of fault.'],
      ['Contributory negligence', 'An older rule (still in a few jurisdictions) that any fault by the plaintiff bars recovery.'],
      ['Strict liability', 'Liability without fault, e.g., for abnormally dangerous activities.'],
      ['Three kinds of product defect', 'Manufacturing defect, design defect, failure to warn.'],
    ],
    quiz: [
      { q: 'Which is NOT an element of negligence?', choices: ['Duty', 'Breach', 'Intent to harm', 'Damages'], answer: 2, why: 'Negligence is about carelessness; intent belongs to the intentional torts.' },
      { q: 'A swings at B, misses, and hits C. A is likely liable to C for battery because of…', choices: ['Strict liability', 'Transferred intent', 'Proximate cause', 'Assumption of risk'], answer: 1, why: 'A\'s intent toward B transfers to C.' },
      { q: 'Under pure comparative negligence, a plaintiff 30% at fault with $100,000 in damages recovers…', choices: ['$0', '$30,000', '$70,000', '$100,000'], answer: 2, why: 'Damages are reduced by the plaintiff\'s share of fault: 100,000 less 30%.' },
      { q: 'Blasting with dynamite near homes is a classic example of…', choices: ['An abnormally dangerous activity (strict liability)', 'Assault', 'Contributory negligence', 'A design defect'], answer: 0, why: 'Courts impose strict liability for abnormally dangerous activities like blasting.' },
      { q: '"But for the defendant\'s act, the harm would not have occurred" describes…', choices: ['Proximate cause', 'Actual (factual) cause', 'Duty', 'Breach'], answer: 1, why: 'The but-for test is the usual test of actual cause. Proximate cause is the separate foreseeability limit.' },
      { q: 'A product that came off the line different from its intended design has a…', choices: ['Design defect', 'Manufacturing defect', 'Warning defect', 'No defect'], answer: 1, why: 'A manufacturing defect is a departure from the product\'s own intended design.' },
    ],
    tasks: [
      'IRAC: a driver texting runs a red light and hits a cyclist. Walk through the four negligence elements.',
      'Explain in two sentences how actual cause and proximate cause differ.',
    ],
  },
  {
    id: 'property', title: 'Property', group: 'core', icon: '🏠',
    overview: 'Property is about rights in things, mostly land: how you come to own something, the different kinds of ownership (estates) and how they divide over time, the relationship between landlords and tenants, and rights to use someone else\'s land (easements), plus how the law limits land use (covenants, nuisance and zoning). Expect old vocabulary: fee simple, life estate, remainder.',
    concepts: [
      ['Possession and acquisition', 'Ownership can begin with first possession of unowned things (Pierson v. Post, the fox case, on what counts as possession of a wild animal), and title can pass by sale, gift or will. Adverse possession lets someone gain title by possessing land openly, continuously, exclusively and adversely (hostile) for the statutory period.'],
      ['Estates in land', 'Fee simple absolute (the fullest ownership, lasting forever); life estate (lasting for a person\'s life); and future interests that take effect later, like a remainder or reversion.'],
      ['Concurrent ownership', 'Tenancy in common, joint tenancy (with a right of survivorship), and tenancy by the entirety (for married couples, in some states).'],
      ['Landlord and tenant', 'Kinds of tenancy (term of years, periodic, at will); duties like the implied warranty of habitability for residential leases in most states; constructive eviction; assignment vs. sublease.'],
      ['Easements', 'A right to use another\'s land for a purpose, like a path. They can be created expressly, by implication, by necessity, or by prescription (long adverse use).'],
      ['Land use', 'Covenants and servitudes (promises about land that bind later owners), nuisance (unreasonable interference with use and enjoyment), and zoning by local government.'],
    ],
    cards: [
      ['Fee simple absolute', 'The fullest form of ownership: it lasts indefinitely and can be sold or inherited.'],
      ['Life estate', 'An estate that lasts for the life of a person.'],
      ['Remainder', 'A future interest in a third party that takes effect when a prior estate (often a life estate) ends.'],
      ['Adverse possession elements', 'Actual, open and notorious, exclusive, continuous, and adverse (hostile) possession for the statutory period.'],
      ['Joint tenancy', 'Co-ownership with a right of survivorship: when one owner dies, the others take their share.'],
      ['Tenancy in common', 'Co-ownership without survivorship: each owner\'s share passes by their will or heirs.'],
      ['Easement', 'A right to use someone else\'s land for a specific purpose.'],
      ['Prescriptive easement', 'An easement gained by open, continuous, adverse use for the statutory period.'],
      ['Implied warranty of habitability', 'In most states, residential landlords must keep premises fit to live in.'],
      ['Nuisance', 'A substantial, unreasonable interference with someone\'s use and enjoyment of their land.'],
    ],
    quiz: [
      { q: 'O conveys "to A for life, then to B." What does B have?', choices: ['A fee simple now', 'A remainder', 'A reversion', 'A life estate'], answer: 1, why: 'B\'s interest takes effect when A\'s life estate ends: a remainder.' },
      { q: 'Which co-ownership has a right of survivorship?', choices: ['Tenancy in common', 'Joint tenancy', 'Tenancy at will', 'Periodic tenancy'], answer: 1, why: 'Joint tenants take a deceased co-owner\'s share automatically.' },
      { q: 'Which is NOT usually an element of adverse possession?', choices: ['Open and notorious', 'Continuous', 'Permission from the owner', 'Exclusive'], answer: 2, why: 'Possession must be adverse (hostile). Permission defeats it.' },
      { q: 'A neighbor\'s right to cross your land to reach the road is…', choices: ['A covenant', 'An easement', 'A license only', 'A remainder'], answer: 1, why: 'A right to use another\'s land for a purpose is an easement.' },
      { q: 'Pierson v. Post is a classic case about…', choices: ['Easements by necessity', 'Acquiring possession of a wild animal', 'Zoning', 'Landlord duties'], answer: 1, why: 'It asks who owned a fox: the hunter chasing it or the man who killed and took it.' },
    ],
    tasks: [
      'Draw a timeline for "to A for life, then to B and her heirs": who owns what, and when?',
      'List the elements of adverse possession and give a one-line example of a fact that would defeat each.',
    ],
  },
  {
    id: 'civpro', title: 'Civil Procedure', group: 'core', icon: '⚙️',
    overview: 'Civil Procedure is the rules for how a lawsuit runs, mostly in federal court under the Federal Rules of Civil Procedure (FRCP). The big questions: can this court hear this case (subject-matter jurisdiction) and over this defendant (personal jurisdiction)? What must the complaint say (pleading)? How do parties get information (discovery)? How do cases end before trial (motions, summary judgment)? And which law applies when a federal court hears a state-law claim (the Erie problem)?',
    concepts: [
      ['Subject-matter jurisdiction', 'Federal courts can hear only certain cases, mainly federal questions (claims arising under federal law) and diversity cases (citizens of different states, with more than $75,000 in controversy).'],
      ['Personal jurisdiction', 'The court\'s power over the defendant. Due process requires that the defendant have minimum contacts with the forum state so that suit there is fair (International Shoe Co. v. Washington, 1945).'],
      ['Pleading', 'A complaint must give a short and plain statement of the claim. After Twombly (2007) and Iqbal (2009), it must state enough facts to make the claim plausible, not just possible.'],
      ['Discovery', 'Each side can get relevant, non-privileged information from the other: documents, interrogatories (written questions), depositions (questioning under oath) and requests for admission, proportional to the needs of the case.'],
      ['Summary judgment', 'A case (or part of it) can be decided without trial when there is no genuine dispute of material fact and one side is entitled to judgment as a matter of law.'],
      ['The Erie problem', 'In a diversity case, a federal court applies state substantive law and federal procedural law (Erie Railroad Co. v. Tompkins, 1938). Telling substance from procedure is the hard part; the course covers it at length.'],
    ],
    cards: [
      ['Federal question jurisdiction', 'Federal courts can hear claims arising under federal law.'],
      ['Diversity jurisdiction', 'Federal courts can hear cases between citizens of different states with more than $75,000 in controversy.'],
      ['Complete diversity', 'In diversity cases, no plaintiff may share citizenship with any defendant.'],
      ['Minimum contacts', 'Personal jurisdiction requires contacts with the forum such that suit there is fair (International Shoe).'],
      ['Plausibility pleading', 'A complaint must allege facts making the claim plausible (Twombly and Iqbal).'],
      ['Deposition', 'Questioning a witness under oath before trial, recorded for use in the case.'],
      ['Interrogatories', 'Written questions to another party, answered under oath.'],
      ['Summary judgment', 'Judgment without trial: no genuine dispute of material fact, and the movant is entitled to judgment as a matter of law.'],
      ['Erie doctrine', 'A federal court hearing a state-law claim in diversity applies state substantive law and federal procedure.'],
      ['FRCP', 'The Federal Rules of Civil Procedure, which govern civil cases in federal court.'],
    ],
    quiz: [
      { q: 'A Colorado citizen sues a Texas corporation (incorporated and based in Texas) for $200,000 under state law. A federal court can hear it because of…', choices: ['Federal question jurisdiction', 'Diversity jurisdiction', 'Supplemental jurisdiction only', 'It can\'t'], answer: 1, why: 'The parties are citizens of different states and more than $75,000 is in controversy.' },
      { q: 'Personal jurisdiction is about the court\'s power over…', choices: ['The type of claim', 'The defendant', 'The jury', 'The appeal'], answer: 1, why: 'Subject-matter jurisdiction concerns the kind of case; personal jurisdiction concerns the parties, especially the defendant.' },
      { q: 'Under Twombly and Iqbal, a complaint must…', choices: ['Prove the claim', 'State facts making the claim plausible', 'Attach all evidence', 'Name every witness'], answer: 1, why: 'Plausibility is the pleading standard; proof comes later.' },
      { q: 'Summary judgment is proper when…', choices: ['The judge thinks one side is more credible', 'There\'s no genuine dispute of material fact and the law favors the movant', 'Discovery hasn\'t started', 'The jury can\'t agree'], answer: 1, why: 'It decides cases where there\'s nothing factual for a jury to resolve.' },
      { q: 'In a diversity case, the Erie doctrine says a federal court applies…', choices: ['Federal substantive law', 'State substantive law and federal procedural law', 'Whichever law the plaintiff picks', 'International law'], answer: 1, why: 'Erie v. Tompkins: there\'s no general federal common law for state-law claims; state substantive law governs.' },
    ],
    tasks: [
      'For each of your own three made-up lawsuits, decide whether a federal court has subject-matter jurisdiction, and why.',
      'In two sentences, explain the difference between subject-matter and personal jurisdiction.',
    ],
  },
  {
    id: 'crimlaw', title: 'Criminal Law', group: 'core', icon: '🚔',
    overview: 'Criminal Law (substantive, not procedure) asks what makes conduct a crime and how blameworthy it is. A crime generally requires a guilty act (actus reus) with a guilty mind (mens rea), plus causation and harm for result crimes. The course spends a lot of time on homicide, which is divided by mental state, and on defenses. Many courses use the Model Penal Code (MPC) alongside the common law.',
    concepts: [
      ['Actus reus', 'A voluntary act (or an omission where there\'s a legal duty to act) that the law forbids.'],
      ['Mens rea', 'The mental state required. The MPC defines four levels: purposely, knowingly, recklessly, negligently. Some minor offenses are strict liability (no mental state needed).'],
      ['Homicide categories', 'Murder (with malice aforethought, which includes intent to kill, intent to cause serious bodily harm, extreme recklessness, and felony murder), voluntary manslaughter (an intentional killing in the heat of passion on adequate provocation), and involuntary manslaughter (an unintentional killing by criminal negligence or recklessness, depending on the jurisdiction).'],
      ['Felony murder', 'A killing during certain dangerous felonies can be murder even without intent to kill. Its scope varies by state.'],
      ['Justification defenses', 'The conduct was right under the circumstances: self-defense (reasonable belief that force is needed against imminent unlawful force, proportional), defense of others, necessity.'],
      ['Excuse defenses', 'The conduct was wrong but the defendant isn\'t blameworthy: insanity (tests vary: M\'Naghten, MPC), duress, and in limited cases intoxication.'],
    ],
    cards: [
      ['Actus reus', 'The guilty act: a voluntary act or a legally required omission.'],
      ['Mens rea', 'The guilty mind: the mental state a crime requires.'],
      ['MPC mental states', 'Purposely, knowingly, recklessly, negligently.'],
      ['Strict liability offense', 'A crime requiring no mental state as to some element (often minor regulatory offenses).'],
      ['Malice aforethought', 'The mental state for murder: intent to kill, intent to seriously injure, extreme recklessness, or felony murder.'],
      ['Voluntary manslaughter', 'An intentional killing in the heat of passion upon adequate provocation.'],
      ['Involuntary manslaughter', 'An unintentional killing caused by criminal negligence or recklessness.'],
      ['Felony murder', 'A killing in the course of certain dangerous felonies, treated as murder.'],
      ['Self-defense', 'Using proportional force when reasonably believing it\'s necessary against imminent unlawful force.'],
      ['Justification vs. excuse', 'Justification: the act was right (self-defense). Excuse: the act was wrong but the actor isn\'t blameworthy (insanity, duress).'],
    ],
    quiz: [
      { q: 'Under the MPC, consciously disregarding a substantial and unjustifiable risk is acting…', choices: ['Purposely', 'Knowingly', 'Recklessly', 'Negligently'], answer: 2, why: 'Recklessness is conscious disregard of the risk; negligence is failing to perceive a risk a reasonable person would have.' },
      { q: 'An intentional killing in the heat of passion after adequate provocation is…', choices: ['First-degree murder', 'Voluntary manslaughter', 'Involuntary manslaughter', 'Not a crime'], answer: 1, why: 'Provocation can reduce an intentional killing from murder to voluntary manslaughter.' },
      { q: 'Self-defense is generally classed as…', choices: ['An excuse', 'A justification', 'A failure of actus reus', 'Strict liability'], answer: 1, why: 'Self-defense says the conduct was right in the circumstances: a justification.' },
      { q: 'A crime usually requires…', choices: ['Only a bad thought', 'A voluntary act with the required mental state', 'A conviction in civil court', 'A victim\'s complaint'], answer: 1, why: 'Actus reus plus mens rea is the general formula.' },
      { q: 'Felony murder allows a murder conviction without…', choices: ['Any act', 'Intent to kill', 'A death', 'A felony'], answer: 1, why: 'The intent to commit the underlying felony stands in for malice.' },
    ],
    tasks: [
      'Rank the four MPC mental states from most to least culpable and write a one-line example of each.',
      'IRAC: D shoves V during an argument; V falls, hits their head, and dies. Which homicide category fits best, and what facts would change your answer?',
    ],
  },
  {
    id: 'conlaw', title: 'Constitutional Law', group: 'core', icon: '📜',
    overview: 'Constitutional Law studies the structure of the federal government and the rights the Constitution protects. Structure: judicial review (courts can strike down laws that violate the Constitution), federalism (how power is split between the federal government and the states), and separation of powers (how it\'s split among Congress, the President and the courts). Rights: mainly due process and equal protection under the Fourteenth Amendment, and in many courses free speech. Some schools teach rights as a separate upper-level course.',
    concepts: [
      ['Judicial review', 'The power of courts to declare laws unconstitutional, established in Marbury v. Madison (1803).'],
      ['Federalism', 'The federal government has only enumerated powers (like the Commerce Clause and the spending power); the rest are reserved to the states (Tenth Amendment).'],
      ['Commerce Clause', 'Congress can regulate interstate commerce. Its reach has expanded and been limited over time; the course traces this through key cases.'],
      ['Separation of powers', 'Each branch has its own powers and checks on the others: Congress makes law, the President executes it, courts decide cases.'],
      ['Due process', 'Procedural due process requires fair procedures before the government deprives someone of life, liberty or property. Substantive due process protects certain fundamental rights from government interference.'],
      ['Equal protection', 'Government classifications are reviewed with different levels of scrutiny: strict scrutiny (race, national origin; fundamental rights), intermediate scrutiny (sex), and rational basis (most others).'],
      ['Levels of scrutiny', 'Strict: the law must be narrowly tailored to a compelling interest. Intermediate: substantially related to an important interest. Rational basis: rationally related to a legitimate interest.'],
    ],
    cards: [
      ['Marbury v. Madison (1803)', 'Established judicial review: courts can declare laws unconstitutional.'],
      ['Federalism', 'Power divided between the federal government (enumerated powers) and the states (reserved powers).'],
      ['Tenth Amendment', 'Powers not delegated to the federal government are reserved to the states or the people.'],
      ['Commerce Clause', 'Congress\'s power to regulate commerce among the states.'],
      ['Separation of powers', 'Legislative, executive and judicial powers held by separate branches, each checking the others.'],
      ['Strict scrutiny', 'The law must be narrowly tailored to achieve a compelling government interest.'],
      ['Intermediate scrutiny', 'The law must be substantially related to an important government interest (e.g., sex classifications).'],
      ['Rational basis review', 'The law must be rationally related to a legitimate government interest.'],
      ['Procedural due process', 'Fair procedures (notice, a hearing) before the government takes life, liberty or property.'],
      ['Substantive due process', 'Protection of certain fundamental rights from government interference, whatever the procedure.'],
    ],
    quiz: [
      { q: 'Which case established judicial review?', choices: ['Erie v. Tompkins', 'Marbury v. Madison', 'International Shoe v. Washington', 'Palsgraf v. Long Island R.R.'], answer: 1, why: 'Marbury v. Madison (1803).' },
      { q: 'A law classifying by race is reviewed under…', choices: ['Rational basis', 'Intermediate scrutiny', 'Strict scrutiny', 'No review'], answer: 2, why: 'Racial classifications get strict scrutiny.' },
      { q: 'The Tenth Amendment concerns…', choices: ['Free speech', 'Powers reserved to the states or the people', 'Search and seizure', 'Jury trials'], answer: 1, why: 'It reserves undelegated powers to the states or the people.' },
      { q: 'Under rational basis review, a law is upheld if it is…', choices: ['Narrowly tailored to a compelling interest', 'Rationally related to a legitimate interest', 'The least restrictive means', 'Approved by the states'], answer: 1, why: 'Rational basis is the most deferential level of review.' },
      { q: 'Notice and a hearing before losing a government benefit is an example of…', choices: ['Substantive due process', 'Procedural due process', 'Equal protection', 'The Commerce Clause'], answer: 1, why: 'Procedural due process is about fair process before a deprivation.' },
    ],
    tasks: [
      'Make a three-column table of the levels of scrutiny: test, which classifications trigger it, and how often laws survive.',
      'Read the Marbury v. Madison summary on Oyez or Justia (linked in Cases) and write its rule in one sentence.',
    ],
  },
  {
    id: 'lrw', title: 'Legal Research & Writing', group: 'core', icon: '✍️',
    overview: 'Legal Research and Writing (LRW) teaches how to find the law and write about it the way lawyers do. First semester is usually an objective memo: predicting how a court would decide a question, giving both sides. Second semester is often a persuasive brief, arguing one side, followed by an oral argument. You also learn legal citation, usually from The Bluebook or the ALWD Guide.',
    concepts: [
      ['Objective memo', 'An internal document predicting the likely outcome of a legal question, weighing the authorities on both sides. Common parts: question presented, brief answer, facts, discussion, conclusion.'],
      ['Persuasive brief', 'A document filed with a court arguing for one side. It still has to be honest about adverse authority, but frames everything toward your position.'],
      ['Oral argument', 'Presenting your position to a judge or panel, mostly by answering their questions. Prepare to answer the hardest questions about your weak points.'],
      ['Authority', 'Primary authority is the law itself (constitutions, statutes, regulations, cases). Secondary authority explains it (treatises, law review articles, Restatements). Binding authority must be followed; persuasive authority may be.'],
      ['Citation', 'A standardized format so readers can find your sources: The Bluebook or the ALWD Guide to Legal Citation, depending on your school.'],
      ['CREAC', 'A common variant of IRAC for memos: Conclusion, Rule, Explanation (how courts have applied the rule), Application, Conclusion.'],
    ],
    cards: [
      ['Objective memo', 'Predicts how a court will likely decide, weighing both sides.'],
      ['Persuasive brief', 'Argues one side to a court.'],
      ['Primary authority', 'The law itself: constitutions, statutes, regulations, cases.'],
      ['Secondary authority', 'Sources explaining the law: treatises, articles, Restatements.'],
      ['Binding vs. persuasive authority', 'Binding must be followed by the court; persuasive may influence it.'],
      ['The Bluebook', 'A widely used legal citation guide (another is the ALWD Guide).'],
      ['CREAC', 'Conclusion, Rule, Explanation, Application, Conclusion.'],
      ['Brief answer', 'A short, direct answer to the question presented, at the start of a memo.'],
    ],
    quiz: [
      { q: 'An objective memo is meant to…', choices: ['Persuade the court', 'Predict the likely outcome, considering both sides', 'Summarize facts only', 'Replace research'], answer: 1, why: 'The memo informs a supervising lawyer or client about the likely result.' },
      { q: 'Which is primary authority?', choices: ['A law review article', 'A treatise', 'A state statute', 'A Restatement'], answer: 2, why: 'Statutes are law; the others explain it.' },
      { q: 'A decision from another state\'s supreme court is, in your state\'s courts…', choices: ['Binding', 'Persuasive', 'Irrelevant', 'Overruled'], answer: 1, why: 'Courts aren\'t bound by other jurisdictions, but may find them persuasive.' },
      { q: 'In a persuasive brief, adverse controlling authority should be…', choices: ['Left out', 'Addressed honestly', 'Misquoted', 'Put in a footnote only'], answer: 1, why: 'Lawyers have a duty of candor to the court and must disclose directly adverse controlling authority (ABA Model Rule 3.3). Address it and distinguish it.' },
    ],
    tasks: [
      'Rewrite one paragraph of something you\'ve written at work as a brief answer: the answer first, then the reason in one sentence.',
      'Find out which citation guide your school uses (Bluebook or ALWD) and note it in Readiness.',
    ],
  },
  {
    id: 'briefing', title: 'Case Briefing', group: 'skills', icon: '📋',
    overview: 'A case brief is your one-page summary of an opinion, written for you (not filed anywhere). It forces you to understand the case and gets you ready for class. Read the case once quickly for the story and the outcome, then again carefully, filling in each part. Keep briefs short: if you\'re copying paragraphs, you haven\'t found the rule yet. Use the Brief tool here: it saves each brief and searches them.',
    concepts: [
      ['Facts', 'Only the facts that mattered to the decision, in a few sentences.'],
      ['Procedural history', 'What happened in the lower courts and how the case got here (who appealed what).'],
      ['Issue', 'The legal question the court answered, best phrased as a yes/no question that includes the key facts.'],
      ['Holding', 'The court\'s answer to the issue, applied to these facts.'],
      ['Reasoning', 'Why the court decided as it did: the arguments, policies and precedents it relied on.'],
      ['Rule', 'The general principle you take from the case, to apply to new facts.'],
      ['Notes', 'Concurrences, dissents, questions to ask in class, how it fits with other cases.'],
    ],
    cards: [
      ['Parts of a case brief', 'Facts, Procedural History, Issue, Holding, Reasoning, Rule, Notes.'],
      ['How to phrase an issue', 'As a question that includes the key facts and the legal standard ("Does X, when Y, …?").'],
      ['Holding vs. rule', 'The holding answers this case\'s question; the rule is the general principle you apply to new facts.'],
      ['Concurrence', 'An opinion agreeing with the result but for different or additional reasons.'],
      ['Dissent', 'An opinion disagreeing with the majority\'s result.'],
      ['Petitioner / respondent', 'At the Supreme Court: the party who sought review / the party opposing it.'],
    ],
    quiz: [
      { q: 'What belongs in the Facts section of a brief?', choices: ['Every fact in the opinion', 'Only the facts that mattered to the decision', 'Your opinion of the case', 'The dissent'], answer: 1, why: 'A brief is short: keep the legally significant facts.' },
      { q: 'An opinion agreeing with the result but for different reasons is a…', choices: ['Dissent', 'Concurrence', 'Per curiam', 'Holding'], answer: 1, why: 'A concurrence agrees with the outcome.' },
      { q: 'The best way to phrase an issue is…', choices: ['A one-word topic', 'A question that includes the key facts and legal standard', 'The case name', 'The holding'], answer: 1, why: 'A good issue statement shows exactly what was decided and on what facts.' },
    ],
    tasks: [
      'Brief Alice Corp. v. CLS Bank (in Cases) with the Brief tool.',
      'Brief eBay Inc. v. MercExchange and compare its rule with what you expected before reading.',
    ],
  },
  {
    id: 'writing', title: 'Plain-English Writing', group: 'skills', icon: '🖋️',
    overview: 'Clear legal writing uses short sentences, everyday words, active verbs, and the main point first. Cut words that add nothing ("in order to" → "to"; "due to the fact that" → "because"), turn nouns back into verbs ("make a determination" → "determine"), and keep subject and verb close together. These are widely taught plain-language principles (Bryan Garner\'s Legal Writing in Plain English is a standard book on them). Practice with the writing drills: rewrite each sentence shorter and clearer, under the target word count.',
    concepts: [
      ['Active voice', '"The court denied the motion," not "The motion was denied by the court." Use passive only when the actor doesn\'t matter or isn\'t known.'],
      ['Nominalizations', 'Nouns made from verbs ("determination," "utilization") hide the action. Turn them back into verbs.'],
      ['Wordy phrases', '"In order to" → "to"; "at this point in time" → "now"; "with regard to" → "about"; "prior to" → "before."'],
      ['Point first', 'Put the conclusion or main point at the start of the paragraph, then support it.'],
      ['Sentence length', 'Aim for an average of about 20 words, varying length; break up any sentence with several ideas.'],
    ],
    cards: [
      ['"In order to"', '→ "to"'],
      ['"Due to the fact that"', '→ "because"'],
      ['"Prior to"', '→ "before"'],
      ['"Make a determination"', '→ "determine"'],
      ['"At this point in time"', '→ "now"'],
      ['Active voice', 'The actor is the subject: "The court ruled," not "It was ruled by the court."'],
      ['Nominalization', 'A noun made from a verb ("decision" from "decide"); prefer the verb.'],
    ],
    quiz: [
      { q: 'Which is in the active voice?', choices: ['The motion was granted.', 'The judge granted the motion.', 'The motion has been granted by the judge.', 'Granted was the motion.'], answer: 1, why: 'The actor (the judge) is the subject doing the action.' },
      { q: 'The best replacement for "in the event that" is…', choices: ['"if"', '"in case of the event"', '"whereas"', '"notwithstanding"'], answer: 0, why: 'One word does the job.' },
      { q: '"The committee made a decision to conduct a review of the policy" is best rewritten as…', choices: ['"A decision was made by the committee to review the policy."', '"The committee decided to review the policy."', '"The committee, after deciding, conducted a review of the policy."', 'It\'s fine as is.'], answer: 1, why: 'Turn the nominalizations ("decision," "review") back into verbs.' },
    ],
    tasks: ['Do three writing drills today.', 'Take a paragraph from an old email and cut it by a third without losing meaning.'],
  },
];

/** Every card with its id and module: [{ id, module, front, back }]. */
export const ALL_CARDS = MODULES.flatMap((m) => m.cards.map(([front, back], i) => ({ id: `${m.id}:${i}`, module: m.id, front, back })));
export const moduleById = (id) => MODULES.find((m) => m.id === id) ?? null;

// ---- cases to brief: real, well-known decisions, linked to free sources (not reproduced here) ----
// links: Justia (supreme.justia.com/cases/federal/us/{vol}/{page}/), Cornell LII (law.cornell.edu/supremecourt/text/
// {vol}/{page}), Oyez (oyez.org/cases/{term}/{docket}).
const us = (vol, page) => ({ justia: `https://supreme.justia.com/cases/federal/us/${vol}/${page}/`, lii: `https://www.law.cornell.edu/supremecourt/text/${vol}/${page}` });
export const CASES = [
  { id: 'alice', name: 'Alice Corp. v. CLS Bank International', cite: '573 U.S. 208 (2014)', topic: 'Patent: eligible subject matter', ip: true, summary: 'Claims to a computer-implemented scheme for mitigating settlement risk were held patent-ineligible: an abstract idea (intermediated settlement) implemented on a generic computer doesn\'t become patentable. The Court applied the two-step framework from Mayo v. Prometheus.', links: { ...us(573, 208), oyez: 'https://www.oyez.org/cases/2013/13-298' } },
  { id: 'warhol', name: 'Andy Warhol Foundation for the Visual Arts, Inc. v. Goldsmith', cite: '598 U.S. 508 (2023)', topic: 'Copyright: fair use', ip: true, summary: 'Licensing a Warhol image based on Lynn Goldsmith\'s photograph of Prince to a magazine was not fair use under the first factor: that use shared substantially the same commercial purpose as the photograph, so it wasn\'t sufficiently transformative.', links: { ...us(598, 508), oyez: 'https://www.oyez.org/cases/2022/21-869' } },
  { id: 'ebay', name: 'eBay Inc. v. MercExchange, L.L.C.', cite: '547 U.S. 388 (2006)', topic: 'Patent: remedies', ip: true, summary: 'A patent holder who wins isn\'t automatically entitled to a permanent injunction; courts apply the traditional four-factor equitable test (irreparable injury, inadequate legal remedies, balance of hardships, public interest).', links: { ...us(547, 388), oyez: 'https://www.oyez.org/cases/2005/05-130' } },
  // VERIFY: the cases below are well-known; check each summary and link before relying on it.
  { id: 'chakrabarty', name: 'Diamond v. Chakrabarty', cite: '447 U.S. 303 (1980)', topic: 'Patent: eligible subject matter', ip: true, summary: 'A genetically engineered, human-made bacterium is patentable subject matter: the question is whether it\'s a human-made invention, not whether it\'s alive.', links: { ...us(447, 303), oyez: 'https://www.oyez.org/cases/1979/79-136' } },
  { id: 'feist', name: 'Feist Publications, Inc. v. Rural Telephone Service Co.', cite: '499 U.S. 340 (1991)', topic: 'Copyright: originality', ip: true, summary: 'Facts aren\'t copyrightable, and a white-pages listing arranged alphabetically lacks the minimal creativity copyright requires; "sweat of the brow" effort alone doesn\'t earn protection.', links: { ...us(499, 340), oyez: 'https://www.oyez.org/cases/1990/89-1909' } },
  { id: 'ksr', name: 'KSR International Co. v. Teleflex Inc.', cite: '550 U.S. 398 (2007)', topic: 'Patent: obviousness', ip: true, summary: 'Rejected a rigid application of the "teaching, suggestion, motivation" test for obviousness in favor of a more flexible, common-sense inquiry.', links: { ...us(550, 398), oyez: 'https://www.oyez.org/cases/2006/04-1350' } },
  { id: 'campbell', name: 'Campbell v. Acuff-Rose Music, Inc.', cite: '510 U.S. 569 (1994)', topic: 'Copyright: fair use (parody)', ip: true, summary: 'A commercial parody (2 Live Crew\'s "Pretty Woman") can be fair use; commercial character is one consideration, not a presumption against fair use, and transformativeness matters.', links: { ...us(510, 569), oyez: 'https://www.oyez.org/cases/1993/92-1292' } },
  { id: 'marbury', name: 'Marbury v. Madison', cite: '5 U.S. 137 (1803)', topic: 'Constitutional Law: judicial review', ip: false, summary: 'Established that courts can review acts of Congress and declare them void when they conflict with the Constitution.', links: us(5, 137) },
  { id: 'erie', name: 'Erie Railroad Co. v. Tompkins', cite: '304 U.S. 64 (1938)', topic: 'Civil Procedure: Erie doctrine', ip: false, summary: 'There is no general federal common law: in diversity cases, federal courts apply state substantive law, including state judge-made law.', links: us(304, 64) },
  { id: 'intlshoe', name: 'International Shoe Co. v. Washington', cite: '326 U.S. 310 (1945)', topic: 'Civil Procedure: personal jurisdiction', ip: false, summary: 'A state can exercise jurisdiction over an out-of-state defendant with "minimum contacts" with the state such that the suit doesn\'t offend "traditional notions of fair play and substantial justice."', links: us(326, 310) },
];

// ---- writing drills: wordy sentences (written for this app) to rewrite under the target word count ----
export const DRILLS = [
  { id: 'w1', text: 'In order to make a determination as to whether the contract is enforceable, it is necessary for the court to engage in an examination of the conduct of the parties.', target: 14, hint: 'Turn "make a determination" and "engage in an examination" into verbs; drop "in order".' },
  { id: 'w2', text: 'Due to the fact that the defendant failed to provide notice prior to the commencement of the construction, the plaintiff was not able to raise an objection in a timely manner.', target: 16, hint: '"Due to the fact that" → "because"; "prior to" → "before"; "raise an objection" → "object".' },
  { id: 'w3', text: 'It is the opinion of this office that there is a significant likelihood that the motion will be granted by the court at some point in the near future.', target: 10, hint: 'Who thinks what? Put the actor first, and use the active voice.' },
  { id: 'w4', text: 'The tenant, who had been residing in the apartment for a period of time in excess of five years, made a request for the landlord to effectuate repairs to the heating system.', target: 16, hint: '"For a period of time in excess of" → "for more than"; "made a request" → "asked".' },
  { id: 'w5', text: 'With regard to the issue of damages, it should be noted that the plaintiff has the burden of establishing the amount of the loss with a reasonable degree of certainty.', target: 15, hint: 'Cut "with regard to" and "it should be noted that"; start with the plaintiff.' },
  { id: 'w6', text: 'At this point in time, the committee has not yet reached a final decision with respect to the question of whether the policy should be subject to revision.', target: 11, hint: '"At this point in time" → "now" or cut it; "reached a decision" → "decided".' },
  { id: 'w7', text: 'There are a number of factors that the court will take into consideration when it is making its decision regarding the award of custody.', target: 11, hint: 'Cut "there are"; "take into consideration" → "consider".' },
  { id: 'w8', text: 'The witness gave testimony to the effect that she was of the belief that the car was being operated at a rate of speed that was excessive.', target: 9, hint: '"Gave testimony to the effect that" → "testified"; "was of the belief" → "believed".' },
];

// ---- prep books (chapters you add as you read: no chapter list is assumed) ----
export const BOOKS = [
  { id: 'maybe', title: 'Getting to Maybe', authors: 'Richard Michael Fischl and Jeremy Paul', about: 'How to write law school exams: why issue-spotting fact patterns reward analysis of ambiguity.' },
  { id: 'ride', title: '1L of a Ride', authors: 'Andrew J. McClurg', about: 'A practical guide to the first year of law school.' },
  { id: 'plain', title: 'Legal Writing in Plain English', authors: 'Bryan A. Garner', about: 'Principles and exercises for clear legal writing.' },
];

// ---- readiness checklists ----
export const CHECKLISTS = [
  { id: 'money', title: 'Money', items: [['fafsa', 'File the FAFSA for 2027–28 (check each school\'s priority date)'], ['aid-forms', 'Send any school-specific financial aid forms'], ['negotiate', 'Ask admitted schools about scholarship reconsideration, with competing offers'], ['budget', 'Draft a 1L-year budget (tuition, rent, books, health insurance)'], ['loans', 'Compare loan options and accept aid packages']] },
  { id: 'decide', title: 'Deciding', items: [['visit', 'Visit or attend admitted students days'], ['compare', 'Fill in the comparison in Tracker (scholarship, net cost, IP programs)'], ['deposit', 'Pay the seat deposit at the school you choose (and note others\' deadlines)'], ['withdraw', 'Withdraw from schools you won\'t attend, once decided']] },
  { id: 'life', title: 'Work and moving', items: [['notice', 'Give notice at work'], ['housing', 'Find housing near your school'], ['move', 'Plan the move'], ['insurance', 'Sort out health insurance (school plan or other)']] },
  { id: 'school', title: 'The school', items: [['orientation', 'Sign up for orientation (and any pre-orientation program)'], ['support', 'Find the academic support office'], ['counseling', 'Find the counseling and wellness office'], ['books', 'Get your 1L casebooks once the book list is out'], ['citation', 'Find out which citation guide LRW uses (Bluebook or ALWD)'], ['grading', 'Read the school\'s grading policy (is there a curve?)']] },
  { id: 'rest', title: 'Rest', items: [['rest', 'Plan at least a week or two of real rest before orientation']] },
];
export const CHECK_IDS = CHECKLISTS.flatMap((c) => c.items.map(([id]) => `${c.id}:${id}`));
