# Football Tournament 2026 — setup guide (বাংলা)

এই প্রজেক্টে আছে: মোবাইল-ফ্রেন্ডলি রেজিস্ট্রেশন ওয়েবসাইট, ৫০০ টাকার ফি তথ্য, bKash/Nagad নম্বর, Transaction ID submission, SQLite database এবং private admin dashboard।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- এই ZIP তৈরি হওয়া মানে সাইটটি ইন্টারনেটে live হয়েছে—এমন নয়। Hosting/server-এ deploy করতে হবে।
- bKash/Nagad নম্বর `01816757246` কনফিগার করা আছে, কিন্তু নম্বরটি দুই সার্ভিসেই আপনার নিজের Personal account কি না যাচাই করুন।
- Personal account-এ Send Money গ্রহণ করা যায় কি না অ্যাপ/প্রোভাইডারের নিয়ম অনুযায়ী যাচাই করুন। QR কোড ইচ্ছাকৃতভাবে যোগ করা হয়নি; আসল অ্যাপ-জেনারেটেড QR image না পাওয়া পর্যন্ত QR বানিয়ে দেখানো নিরাপদ নয়।
- এই starter-এ Transaction ID কেবল জমা হয়; এটি স্বয়ংক্রিয়ভাবে টাকা পেয়েছে কি না যাচাই করতে পারে না। Admin-কে নিজের bKash/Nagad অ্যাপে লেনদেন মিলিয়ে তারপর Approve করতে হবে।
- Online deployment-এর আগে HTTPS, secure environment variables, database backup এবং provider terms নিশ্চিত করুন।

## লোকাল কম্পিউটারে চালানো
প্রয়োজন: Node.js 20 বা নতুন।

1. ZIP extract করুন।
2. Terminal-এ project folder খুলুন।
3. `npm install` চালান।
4. `.env.example` কপি করে `.env` নাম দিন।
5. একটি নতুন admin password hash বানান:
   `node -e "const b=require('bcryptjs'); console.log(b.hashSync('YOUR_NEW_STRONG_PASSWORD', 12))"`
6. `.env`-এ `ADMIN_PASSWORD_HASH`-এর জায়গায় hash বসান। এখানে চ্যাটে দেওয়া password ব্যবহার করবেন না; নতুন password নিন।
7. `SESSION_SECRET`-এ দীর্ঘ random secret দিন (কমপক্ষে ৩২ অক্ষর)।
8. `npm start` চালান।
9. ব্রাউজারে `http://localhost:3000` খুলুন। Admin: `http://localhost:3000/admin.html`।

## Live করার আগে
- Node.js hosting (যেমন Render/Railway/Fly.io বা VPS) বেছে নিন।
- Hosting dashboard-এ `.env`-এর মানগুলো Environment Variables হিসেবে দিন; `.env` ফাইল public repository-তে দেবেন না।
- Persistent disk/volume লাগবে, কারণ SQLite database `data/`-তে থাকে। Persistent storage না থাকলে redeploy-এ data হারাতে পারেন।
- Production-এ `NODE_ENV=production`, শক্তিশালী `SESSION_SECRET`, HTTPS এবং backup চালু করুন।
- Admin password hash নতুন করে সেট করুন।
- bKash/Nagad নম্বর ও account type বাস্তবে যাচাই করুন।
- QR চাইলে bKash এবং Nagad অ্যাপ থেকে পাওয়া আসল QR image `public/`-এ যুক্ত করে সাইটে দেখাতে হবে।

## Admin features
- `/admin.html` থেকে login
- player list, phone, team, area, payment method, TrxID
- Pending / Approved / Rejected status
- Admin-only status updates

## Database
SQLite file: `data/tournament.db`। Player data server-এ থাকে; browser localStorage-এ নয়।
