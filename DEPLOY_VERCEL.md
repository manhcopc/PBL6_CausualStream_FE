# Triển khai Frontend trên Vercel

Frontend là repo Git riêng. Vercel chỉ thấy mã đã commit và push lên remote của repo này.

1. Sau khi Backend trên Render có URL HTTPS, vào Vercel → **Add New** → **Project**, kết nối đúng repo Frontend.
2. Dùng framework preset **Vite**, Root Directory là gốc repo, Build Command `npm run build`, Output Directory `dist` (các giá trị Vite mặc định cũng được).
3. Trong **Environment Variables**, đặt `VITE_API_BASE_URL=https://ten-backend.onrender.com` cho Production. Chỉ điền origin, không thêm `/api/v1` hay dấu `/` cuối. Đây là biến build time: thay đổi xong phải redeploy để bundle mới nhận giá trị.
4. Deploy. Mở `/live`, `/history` hoặc `/system` trực tiếp và refresh để xác nhận `vercel.json` chuyển các route SPA về `index.html`.
5. Sao chép origin production `https://ten-du-an.vercel.app` sang `CORS_ALLOWED_ORIGINS` trên Render rồi redeploy Backend. Kiểm tra lại từ trình duyệt. Frontend tự đổi URL Backend HTTPS thành WebSocket WSS cho LIVE.

Frontend **không cần** `DATABASE_URL`, Supabase anon key, service role key hoặc địa chỉ AI. Mọi lệnh gọi dữ liệu đi qua Backend. Nếu AI chưa kết nối, DEMO và lịch sử vẫn dùng được; danh sách model và LIVE cần AI.

Nguồn: [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Vercel SPA rewrites](https://vercel.com/kb/guide/why-is-my-deployed-project-giving-404), [Vercel environment variables](https://vercel.com/docs/environment-variables).
