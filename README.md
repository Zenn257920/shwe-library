# ရွှေစာကြည့်တိုက် (Shwe Library)

မြန်မာ Wikipedia (my.wikipedia.org) ဆောင်းပါးများကို စာအုပ်အဖြစ်
(ပရိုဂရမ်မင်း hall တွင် English Wikipedia ဆောင်းပါးများလည်း ပါဝင်သည်)
လမ်းလျှောက်ဖတ်နိုင်သော 3D စာကြည့်တိုက်။ Next.js + TypeScript + Three.js။

## Run

```bash
npm install
npm run dev
```

http://localhost:3000 တွင် ဖွင့်ပါ။

Production build:

```bash
npm run build
npm start
```

## စာအုပ်ဒေတာ

စာအုပ်အမည် + အကျဉ်းချုပ်များကို `data/books.json` တွင် embed ထားသောကြောင့်
Wikipedia ပိတ်ထားသော နေရာတွင်လည်း ဖတ်နိုင်သည်။ ဒေတာအသစ် ပြန်ဆွဲရန်:

```bash
npm run fetch-books
```

`scripts/fetch-books.mjs` က my.wikipedia.org API မှ hall အလိုက်
(သမိုင်း၊ ပထဝီ၊ ယဉ်ကျေးမှု၊ သိပ္ပံ၊ အားကစား၊ အနုပညာ)
ဆောင်းပါးအစစ်များကို ဆွဲပြီး `data/books.json` ကို ပြန်ရေးသည်။
Hall/category ပြောင်းလိုလျှင် script ထိပ်ပိုင်းရှိ `HALLS` ကို ပြင်ပါ။

စာအုပ်တစ်အုပ်ချင်း၏ စာသားအပြည့်အစုံကို `public/books/<id>.json` တွင်
သိမ်းထားပြီး စာအုပ်ဖွင့်မှသာ load လုပ်သည်။ Reader သည် page လှန်၍
ဖတ်ရသော စာအုပ်ပုံစံဖြစ်သည်။ စာသားအပြည့် ပြန်ဆွဲရန်:

```bash
npm run fetch-fulltext
```

ပရိုဂရမ်မင်း hall (မြန်မာ + English Wikipedia) ကို ပြန်ဆွဲရန်:

```bash
npm run fetch-programming
```

`fetch-books` ကို ပြန် run လျှင် ပရိုဂရမ်မင်း hall ပျောက်သွားမည်ဖြစ်သောကြောင့်
နောက်မှ `fetch-programming` ကို ပြန် run ပါ။

## Controls

- Desktop: WASD / arrow keys + mouse drag
- Phone: joystick + drag
- စာအုပ်ကို နှိပ်လျှင် ဖတ်နိုင်သည်။ "စာရင်း" မှ ရှာဖွေနိုင်သည်။

## License

ဆောင်းပါးစာသားများ — မြန်မာ / English Wikipedia, CC BY-SA 4.0။
