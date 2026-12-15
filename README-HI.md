# PEPE Mining अपडेट

पहले अपने GitHub प्रोजेक्ट और Supabase डेटा का बैकअप लें। यह पैकेज पहले दिए Pepe-Source पर आधारित है। अगर बाद में आपने कोई फाइल बदली है तो बदलाव मिलाएँ। पहले अलग टेस्ट प्रोजेक्ट में जाँचें।

## 1. Supabase

- src/config/appConfig.ts में दिए प्रोजेक्ट की URL और publishable key जाँचें। API में SUPABASE_URL उसी प्रोजेक्ट की होनी चाहिए। टेस्ट के लिए दोनों जगह टेस्ट प्रोजेक्ट रखें।
- SQL Editor में इसी ZIP का supabase_schema.sql पूरा चलाएँ। पुराने SQL को फिर से न चलाएँ। यह स्क्रिप्ट पुरानी छह टेबल के access grants और policies बदलती है। पुराने ऐप से सीधे balance लिखना बंद होगा। साथ में नया ऐप deploy करें। दूसरी apps भी इन्हीं tables पर हों तो पहले उनकी permissions मिलाएँ।
- Authentication → Users में अपने एडमिन अकाउंट का UID कॉपी करें। नीचे YOUR-ADMIN-UID को उसी UUID से बदलकर अलग SQL query चलाएँ। Email या Telegram ID यहाँ न डालें।

```sql
insert into public.pepe_admins (uid)
values ('YOUR-ADMIN-UID'::uuid)
on conflict do nothing;
```

## 2. Vercel और GitHub

- Vercel प्रोजेक्ट में Production के लिए TELEGRAM_BOT_TOKEN पहले से सेट है तो रहने दें। SUPABASE_SERVICE_ROLE_KEY में उसी Supabase प्रोजेक्ट की backend secret key या legacy service_role key डालें। दोनों को Secret रखें। SUPABASE_URL में प्रोजेक्ट का https URL डालें। किसी secret को GitHub, VITE_ variable, frontend या चैट में न रखें।
- ZIP extract करें। अंदर के api, src और public सहित सभी फोल्डर और फाइलें repository की root में रखें। package.json और index.html सीधे root में दिखें। पुराने api/verify-telegram.ts को बदलना है। package-lock.json भी अपडेट करें।
- GitHub commit के बाद Vercel का नया Production deployment Ready होने दें। अगर variables बाद में जोड़े हैं तो Redeploy करें। स्थानीय build के लिए npm ci और npm run build चलाएँ। अकेले Vite से Telegram API नहीं चलेगी।
- यूज़र Mini App केवल Telegram से खुलेगा। BotFather में Pepemining का URL सही Production URL पर रखें। यूज़र लिंक https://t.me/Pepetokenmining_bot/Pepemining है। अनिवार्य चैनलों में बॉट को admin रखें। Private channel के लिए numeric chat ID और अलग join URL दें।

## 3. एडमिन पैनल

- अपने domain पर /admin खोलें। Supabase वाले एडमिन अकाउंट से लॉगिन करें। पुराना लॉगिन हो तो sign out करके दोबारा लॉगिन करें।
- App & Ads Settings में PEPE per verified referral सेट करके Save करें। डिफॉल्ट 0 है। Mining hours को 24 रखें। Watch Ad 2 के लिए अपना HTTPS sponsor link डालें। खाली रहेगा तो बटन बंद रहेगा।
- Welcome text और optional public HTTPS photo URL सेट करें। खाली फोटो फील्ड पर public/welcome.png इस्तेमाल होगा। Connect Telegram /start एक बार दबाएँ। यह बॉट का मौजूदा webhook बदलता है। अगर दूसरा bot backend इस्तेमाल हो रहा है तो पहले handlers मिलाएँ। Production URL सार्वजनिक होना चाहिए।
- अपने बॉट को /start भेजकर फोटो, टेक्स्ट और Open PEPE Mining बटन जाँचें। यूज़र को भी बॉट शुरू करना या लिखने की अनुमति देना ज़रूरी हो सकता है। बॉट ब्लॉक होने पर संदेश नहीं पहुँचेंगे।
- Users में Block / Unblock और Message हैं। ID खाली हो तो संदेश सभी सक्रिय Telegram अकाउंट को जाएगा। पहले अपनी ID पर टेस्ट करें। केवल सहमत प्राप्तकर्ताओं को भेजें। भेजते समय टैब खुला रखें। विफल संदेश अपने आप दोबारा नहीं भेजे जाते।
- Withdrawals में असली भुगतान पूरा हो जाने पर उसी ट्रांजैक्शन का 0x और 64 hex अंकों वाला hash डालकर Mark Paid करें। इससे रिकॉर्ड और बॉट सूचना अपडेट होती है। कोड खुद पैसा ट्रांसफर या ब्लॉकचेन की जाँच नहीं करता। Reject से राशि एक बार लौटती है। पहले के रिकॉर्ड में अगर पहले से मैनुअल रिफंड हुआ है तो उसे दोबारा Reject न करें।

## 4. टेस्ट

- यूज़र A से Invite → Share Invite Link खोलें। एक बिल्कुल नया यूज़र B उसी लिंक से प्रवेश करके ज़रूरी चैनल जाँच पूरी करे। A को एक ही क्रेडिट और बॉट सूचना मिलनी चाहिए। वही लिंक दोबारा खोलने पर दूसरा क्रेडिट नहीं मिलेगा। लिंक शेयर करने भर से इनाम नहीं जुड़ता।
- Top में सबसे अधिक कुल कमाई वाला पहले दिखेगा। बराबरी पर पहले जुड़े यूज़र को प्राथमिकता है। Top 100 हर 20 सेकंड में अपडेट होता है। Block करने पर सर्वर अगली रिक्वेस्ट रोकता है। Unblock के बाद यूज़र Mini App दोबारा खोले।
- पुराने यूज़र की शुरुआती कुल कमाई उपलब्ध हिस्ट्री और बैलेंस के आधार पर अनुमान है। पहले की डिवाइस पर रखी अधूरी माइनिंग और पुराने टास्क दावों की पूरी जानकारी सर्वर पर नहीं थी। पुराने यूज़र का पहला नया टाइमर SQL अपडेट से चलेगा। पुरानी एक बार वाली टास्क को दोबारा क्लेम होने से बचाने के लिए उन्हें जाँचें और ज़रूरत हो तो निष्क्रिय करें।
- होम पर स्वतः विज्ञापन कोड हटा है। Claim पर विज्ञापन विफल हुआ तो इनाम तैयार रहता है। Watch Ad 1 और Claim में SDK का परिणाम उपयोग होता है। Watch Ad 2 टाइमर है। Monetag की सर्वर पुष्टि और दूसरे सोशल प्लेटफॉर्म पर फॉलो की पुष्टि नहीं जोड़ी गई है। असली भुगतान से पहले इन्हें सत्यापित करें। पुराने असत्यापित बैलेंस की भी जाँच करें।
