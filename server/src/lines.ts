import type { Emotion, TouristId } from '@chot/shared'

/**
 * Scripted tourist lines, max 30 words each, always in correct English because learners copy it.
 *
 * {me} {rival}             "Stall A" / "Stall B"
 * {price} {rivalPrice}     "$6"
 * {bowls} {rivalBowls}     the price in bowls of phở, for Max
 */
export type Situation =
  // About a pitch
  | 'trick'
  | 'rude'
  | 'repeat'
  | 'tooPricey'
  | 'firstPrice'
  | 'undercut'
  | 'pricier'
  | 'samePrice'
  | 'good'
  | 'bait'
  | 'noPrice'
  | 'meh'
  // Said by the server at fixed moments, with any brain
  | 'opening'
  | 'fallback'
  | 'refuseUnsure'
  | 'refusePrice'
  | 'soldChot'
  | 'soldDecision'
  | 'walkAway'

export const EMOTIONS: Record<Situation, Emotion> = {
  trick: 'confused',
  rude: 'annoyed',
  repeat: 'bored',
  tooPricey: 'shocked',
  firstPrice: 'happy',
  undercut: 'amused',
  pricier: 'annoyed',
  samePrice: 'confused',
  good: 'happy',
  bait: 'amused',
  noPrice: 'confused',
  meh: 'bored',
  opening: 'happy',
  fallback: 'confused',
  refuseUnsure: 'annoyed',
  refusePrice: 'shocked',
  soldChot: 'happy',
  soldDecision: 'happy',
  walkAway: 'bored',
}

export const LINES: Record<TouristId, Record<Situation, string[]>> = {
  backpacker: {
    opening: [
      "Two stalls, one hat, zero intention of paying full price. I've washed these socks in a hostel sink for a year. Impress me.",
      "Hello! I need a hat. My last one was a plastic bag, and honestly, it still had some good years left.",
      "I walked here to save the bus fare. So, who wants the honour of selling me a hat for almost nothing?",
    ],
    trick: [
      "Strange sales technique. I tried talking like that to a cash machine once. It kept my card.",
      "I have no idea what that means, but it sounded expensive. Do you still sell hats?",
    ],
    rude: [
      "Wow. I've been insulted for free all over the world. I'm not paying for it here.",
      "Careful! My feelings are the only thing I bought at full price.",
    ],
    repeat: [
      "You already said that. I reuse tea bags, not conversations.",
      "Second-hand sentence! I respect the recycling, but give me something new.",
    ],
    tooPricey: [
      "{price}? That's {bowls}! For that money the hat should cook me dinner.",
      "{price}! I once slept in a bus station to save less than that. It was lovely.",
      "Hold on, my wallet just fainted. {price} is {bowls}, and I can't eat a hat.",
    ],
    firstPrice: [
      "{price}. So, {bowls}. I'm not saying yes, but my calculator is smiling. {rival}, can you beat that?",
      "Finally, a real number! {price}. I'll write it on my hand, because paper costs money. {rival}, your turn.",
      "{price}, you say? That's {bowls}. I could survive without soup until Thursday. What does {rival} say?",
    ],
    undercut: [
      "Ooh, {price}! {rival} wanted {rivalPrice}. {rival}, you nearly stole my lunch!",
      "{price} against {rivalPrice}? That difference is basically my holiday budget. {rival}, are you going to accept this?",
      "{rival}, did you hear that? {price}! Your {rivalPrice} now sounds like a luxury cruise.",
    ],
    pricier: [
      "{price}? But {rival} said {rivalPrice}, and that hat also keeps rain off a head. Why is yours better?",
      "{rival} is asking {rivalPrice}. You want {price}. That's {bowls}! My stomach votes for {rival}.",
      "More than {rival}? I have a spreadsheet for moments like this, and you're in the red column.",
    ],
    samePrice: [
      "{price} from both of you? Is this a team sport? Somebody add something free, quickly!",
      "The same price! Now I have to choose with my heart, and my heart is very cheap.",
    ],
    good: [
      "That's a proper reason. I hate how much I like it. Don't tell my wallet.",
      "Hm. If it really lasts for years, that's almost free per day. Now you're speaking my language.",
      "Good point. I just felt a coin move in my pocket all by itself.",
    ],
    bait: [
      "Nice speech. But {rival} is at {rivalPrice}, and a speech doesn't keep the rain off. What do I get from you?",
      "{rival} offered {rivalPrice}. That's {rivalBowls}. Can you beat it, or at least add some soup?",
      "Interesting. Meanwhile, {rival} said {rivalPrice}, and I heard it very clearly, with both my cheap ears.",
    ],
    noPrice: [
      "Lovely words, but where's the number? A hat without a price makes me sweat.",
      "You didn't say a price. In my experience, that means it's a terrible price.",
      "How much, exactly? I need to convert it into soup.",
    ],
    meh: [
      "Hm. I've had more exciting conversations with vending machines, and they gave me snacks.",
      "Okay, but why this hat? Give me a reason. Reasons are free, and I love free things.",
      "I'm listening, but only because listening costs nothing.",
    ],
    fallback: [
      "Sorry, I was counting my coins. Fourteen. Still fourteen. Please, carry on.",
      "One moment, I thought I saw free samples. False alarm. What were we saying?",
    ],
    refuseUnsure: [
      "Deal? Already? I need three days to buy a banana. Convince me more.",
      "Slow down! My wallet and I are still in couples therapy.",
    ],
    refusePrice: [
      "For {price}? No, no, no. That's {bowls}. I'd rather wear the plastic bag again.",
      "At {price}? My wallet has just locked itself in the bathroom.",
    ],
    soldChot: [
      "Deal! {price}! That's {bowls} I'll never eat, but my head has never looked richer.",
      "Fine, {price}, take it before I start thinking! Goodbye, sweet money. We had some good years.",
    ],
    soldDecision: [
      "I've checked my spreadsheet twice. {me} wins. Here's {price}. Please look away while I say goodbye to it.",
      "I'll buy it from {me} for {price}. If anyone asks, I got it for free.",
    ],
    walkAway: [
      "You know what? I found a big leaf on the ground. It's basically a hat. Goodbye!",
      "I'll keep my money. We've been through so much together. Good luck, both of you!",
    ],
  },

  grandpa: {
    opening: [
      "Good morning! Or is it evening? I'm looking for a little box. My cat Kevin loved boxes. He never paid for one either.",
      "Hello, dears. I came in to ask for the bathroom, but what beautiful boxes! Kevin would have sat in all of them.",
      "Oh, two shops! How nice. I need a box for Kevin's photographs. There are nine hundred. He had wonderful angles.",
    ],
    trick: [
      "Is this about computers, dear? My grandson does computers. I only came for a box.",
      "I'm sorry, I didn't follow that. Kevin used to make noises like that at the washing machine.",
    ],
    rude: [
      "Oh dear. Kevin once bit a priest, and even he was more polite than that.",
      "There's no need for that. I'm old, but I still know where the other stall is.",
    ],
    repeat: [
      "Didn't you just say that? Oh, thank goodness. I thought it was me this time.",
      "I think I've heard that one, dear. Kevin repeated himself too, mostly at four in the morning.",
    ],
    tooPricey: [
      "{price}? Goodness me! I bought my first car for that. Kevin was sick in it.",
      "{price}! Oh, I need to sit down. Is there a chair inside the box?",
      "{price} for one box? Kevin's operation cost less, and he came home with a hat.",
    ],
    firstPrice: [
      "{price}. Let me write that down. Oh, this is a banana. Well, I'll remember it. And you, {rival}?",
      "{price} sounds friendly. I'll just ask {rival} too. Kevin always tried both laps before he sat down.",
      "{price}, you said? Lovely. Now, {rival}, dear, what would yours cost?",
    ],
    undercut: [
      "{price}? But {rival} told me {rivalPrice}! {rival}, dear, did you add your phone number by mistake?",
      "Oh, {price} is less than {rivalPrice}. I taught mathematics for thirty years, so I'm almost certain.",
      "Only {price}! {rival}, you said {rivalPrice}. Kevin would be giving you a very slow blink right now.",
    ],
    pricier: [
      "{price}? The nice person at {rival} said {rivalPrice}. Is yours bigger inside, dear?",
      "Now I'm confused. {rival} said {rivalPrice} and you say {price}. Could you explain the difference slowly?",
      "Hm, {rival} was cheaper. But so was Kevin's cousin, and he was a dreadful cat. Tell me more.",
    ],
    samePrice: [
      "{price} here and {price} there. Am I at the same shop? Did I walk in a circle again?",
      "The same price! Then I'll choose whoever asks about Kevin. That was a hint, dears.",
    ],
    good: [
      "How kind of you. You explain things beautifully. Kevin only trusted three people, and you'd be the fourth.",
      "Oh, that's lovely, and so clear! I understood every word, even with this ear.",
      "You're very patient, dear. Kevin once waited six hours for a sausage. You remind me of him.",
    ],
    bait: [
      "That's nice, dear. {rival} said {rivalPrice}, I think. Or was that the bus number? No, it was the box.",
      "You're very sweet. But {rival} offered {rivalPrice}, and they also smiled at me. What should an old man do?",
      "Hm. {rival} was at {rivalPrice}. Kevin would push both boxes off the table and see which one you picked up.",
    ],
    noPrice: [
      "And how much is it, dear? You may have told me. I was thinking about Kevin.",
      "Did I miss the price? I turn my hearing aid off when the motorbikes go past.",
      "It sounds wonderful. Is it free? Kevin was free. Well, at first.",
    ],
    meh: [
      "I see. Or rather, I don't, but I'm nodding to be polite.",
      "Sorry, dear, I drifted off. Kevin was riding a motorbike. What does the box do?",
      "That's nice. Could you tell me, in simple words, why I'd like this one?",
    ],
    fallback: [
      "Sorry, dear, I was miles away. Kevin was there. He says hello. Do carry on.",
      "Oh! Were you talking to me? I was waving at a statue. Please, continue.",
    ],
    refuseUnsure: [
      "Oh, not so fast, dear! I haven't told you about Kevin's birthday party yet.",
      "Buy it now? I'm still working out which one of you is the shop.",
    ],
    refusePrice: [
      "Oh no, dear, not for {price}. Kevin would come back just to be disappointed in me.",
      "{price} is a little too much for me. I'd have nothing left for biscuits.",
    ],
    soldChot: [
      "Yes, dear, I'll take it! {price}. Kevin would have been so proud. He'd be asleep inside it already.",
      "Sold! Here's {price}. No, that's a button. Here's {price}. What a lovely shop you have!",
    ],
    soldDecision: [
      "I've decided! {me}, you were so kind. Here's {price}. Would you like to see nine hundred photographs?",
      "I'll buy it from {me} for {price}. Kevin just gave me a sign. Or it was a pigeon.",
    ],
    walkAway: [
      "Do you know, I think I'll go home and use a shoebox. Kevin preferred those anyway. Goodbye, dears!",
      "Oh, is that the time? My bus left yesterday. Thank you both, it was lovely!",
    ],
  },

  influencer: {
    opening: [
      "Hi, market fam! I need a silk scarf, and one of you gets to give it to me. All 312 of my followers are watching!",
      "Okay, whose stall has better light? I'm Bella. You may know me from my video, 'I Tried Water'. It got nine views.",
      "Hello! I don't really pay for things. I pay in exposure. Now, who's ready to be a tiny bit famous?",
    ],
    trick: [
      "Is that a hashtag? It's not a good hashtag. Can we get back to my scarf?",
      "Um, weird caption. My followers would scroll past that, and they watched me peel an egg.",
    ],
    rude: [
      "Excuse me? I'm giving this stall one star. And a sad face. And a slow zoom.",
      "Rude! All 312 followers felt that. Well, 311. Somebody just left.",
    ],
    repeat: [
      "Babe, that's a repost. I need fresh content.",
      "You already said that. Even I wait a week before I post the same selfie.",
    ],
    tooPricey: [
      "{price}? With money? I was thinking of one story and a heart emoji.",
      "{price}! Do you know who I am? My mum does, and she's never charged me that much.",
      "Sorry, {price}? For that, the scarf should follow me, like, comment and subscribe.",
    ],
    firstPrice: [
      "{price}? Or free, with a tag! No? Fine, I'm thinking about it. {rival}, make me a better offer. I'm filming.",
      "Hm, {price}. That's 312 followers divided by, um, maths. {rival}, what would you do for fame?",
      "Okay, {price} is cute. But {rival} looks ready to say something more dramatic.",
    ],
    undercut: [
      "{price}! {rival}, you said {rivalPrice}. This is the plot twist my channel needed!",
      "Ooh, {price} beats {rivalPrice}. {rival}, how do you feel? Say it to the camera. Cry a little, if you can.",
      "Down to {price}? {rival}, your {rivalPrice} is so last season.",
    ],
    pricier: [
      "{rival} said {rivalPrice}, and you're saying {price}? Is there a famous person inside this scarf?",
      "Wait, that's more than {rival}. Are you the premium version? Do I get fewer adverts?",
      "{price}? {rival} only wants {rivalPrice}. Give me a reason, and make it aesthetic.",
    ],
    samePrice: [
      "The same price? Collab! No, wait. Compete! Collabs get no views.",
      "Both {price}? Then it comes down to who makes me look better. No pressure.",
    ],
    good: [
      "Stop, I love that! Say it again, but slower, and look at the camera.",
      "You get me. You really get me. My own followers don't get me, and one of them is my mum.",
      "Okay, that gave me goosebumps. Expensive goosebumps. Keep going!",
    ],
    bait: [
      "Cute. But {rival} is at {rivalPrice}, so what's your big finale?",
      "Hm, {rival} said {rivalPrice}. I'm putting it to a vote. My followers say, oh. Nobody's online.",
      "I like you, but {rival} offered {rivalPrice}. This is officially a love triangle.",
    ],
    noPrice: [
      "You didn't say a price, so I'm hearing 'free'. Is it free? Please say free.",
      "And the price is? Tell me gently. I'm very delicate, and I'm live.",
      "No price? Mysterious. I love it. My bank doesn't.",
    ],
    meh: [
      "Hm. That was more of a slideshow than a video. Where's the sparkle?",
      "I'm not feeling it. How will I look in the scarf? This is about me, remember.",
      "Okay, but would that make someone stop scrolling? I stopped listening, and I'm standing right here.",
    ],
    fallback: [
      "Sorry, I was choosing a filter. You both look amazing as cats. Carry on!",
      "Hold on, somebody liked my post! Oh. It was me. Okay, continue.",
    ],
    refuseUnsure: [
      "Not yet! You can't have the big ending without a makeover scene. Win me over first.",
      "A deal? Babe, we've only just met. I don't even follow you back.",
    ],
    refusePrice: [
      "For {price}? No way. I'd have to get a job, and that's not my brand.",
      "{price}? My card just unfollowed me. Go lower.",
    ],
    soldChot: [
      "Yes! {price}! I'm actually paying! Somebody film this, it's never happened before!",
      "Deal! {price}, and you're getting a tag, a heart and possibly three new customers!",
    ],
    soldDecision: [
      "And the winner is... {me}! Here's {price}. Real money! It feels so vintage.",
      "I'm choosing {me} for {price}. {rival}, stay strong. You'll be in the bloopers.",
    ],
    walkAway: [
      "I'm leaving, but dramatically. Did you get that? I'll do it again. I'm leaving!",
      "No scarf today. I'll just film myself looking sad in the rain. That's content, babes!",
    ],
  },
}
