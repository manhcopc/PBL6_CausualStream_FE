# Triển khai Frontend trên Vercel

Frontend là repo Git riêng. Vercel chỉ thấy mã đã commit và push lên remote của repo này.

1. Sau khi Backend trên Mac truy cập được qua `https://api.happybeans.cloud`, vào Vercel → **Add New** → **Project**, kết nối đúng repo Frontend.
2. Dùng framework preset **Vite**, Root Directory là gốc repo, Build Command `npm run build`, Output Directory `dist` (các giá trị Vite mặc định cũng được).
3. Với triển khai Backend và PostgreSQL trên Mac, đặt `VITE_AUTH_MODE=local` cho Production. Trang tại `happybeans.cloud` dùng `https://api.happybeans.cloud` cố định; với miền khác, đặt `VITE_API_BASE_URL` là origin của Backend (không thêm `/api/v1` hay dấu `/` cuối). Các biến được đưa vào bundle khi build: thay đổi xong phải redeploy. Không cần `VITE_SUPABASE_URL` hoặc `VITE_SUPABASE_PUBLISHABLE_KEY` ở chế độ local.
4. Deploy. Mở `/live`, `/history` hoặc `/system` trực tiếp và refresh để xác nhận `vercel.json` chuyển các route SPA về `index.html`.
5. Gắn `happybeans.cloud` vào project Vercel và cấu hình DNS đúng theo mục Domains của project. Backend local phải cho phép origin chính xác `https://happybeans.cloud` trong `CORS_ALLOWED_ORIGINS`. Frontend tự đổi URL Backend HTTPS thành WebSocket WSS cho LIVE. Cookie đăng nhập local được dùng giữa `happybeans.cloud` và `api.happybeans.cloud`; URL mặc định `*.vercel.app` khác site nên chỉ phù hợp để kiểm tra trang công khai, không dùng để kiểm thử đăng nhập local.

Ở chế độ local, Backend dùng cookie HttpOnly và CSRF token. Khi chưa có SMTP, tự đăng ký và quên mật khẩu bị ẩn; tạo tài khoản ban đầu trên Mac theo [hướng dẫn triển khai local](../backend/docs/local-deployment.md). Không đưa `DATABASE_URL`, mật khẩu, khóa bí mật hoặc địa chỉ AI nội bộ vào Vercel. Mọi lệnh gọi dữ liệu đi qua Backend; danh sách model và LIVE cần AI hoạt động.

Nguồn: [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Vercel SPA rewrites](https://vercel.com/kb/guide/why-is-my-deployed-project-giving-404), [Vercel environment variables](https://vercel.com/docs/environment-variables).
