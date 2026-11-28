# Triển khai Frontend trên Vercel

Frontend là repo Git riêng. Vercel chỉ thấy mã đã commit và push lên remote của repo này.

1. Sau khi Backend trên Render có URL HTTPS, vào Vercel → **Add New** → **Project**, kết nối đúng repo Frontend.
2. Dùng framework preset **Vite**, Root Directory là gốc repo, Build Command `npm run build`, Output Directory `dist` (các giá trị Vite mặc định cũng được).
3. Trong **Environment Variables**, đặt `VITE_API_BASE_URL=https://ten-backend.onrender.com`, `VITE_AUTH_MODE=supabase`, `VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co` và `VITE_SUPABASE_PUBLISHABLE_KEY` từ cùng project Supabase. API URL chỉ là origin, không thêm `/api/v1` hay dấu `/` cuối. Các biến này được đưa vào bundle khi build: thay đổi xong phải redeploy.
4. Deploy. Mở `/live`, `/history` hoặc `/system` trực tiếp và refresh để xác nhận `vercel.json` chuyển các route SPA về `index.html`.
5. Sao chép origin production `https://ten-du-an.vercel.app` sang `CORS_ALLOWED_ORIGINS` trên Render rồi redeploy Backend. Kiểm tra lại từ trình duyệt. Frontend tự đổi URL Backend HTTPS thành WebSocket WSS cho LIVE.

Frontend dùng Supabase publishable key để đăng ký/đăng nhập. Trong Supabase → Authentication → Providers, bật email signup và xác nhận email; trong URL Configuration, đặt Site URL và Redirect URL cho origin Frontend production để email xác nhận quay lại đúng trang. Để cho người ngoài tổ chức Supabase tự đăng ký, phải cấu hình SMTP riêng: dịch vụ email mặc định chỉ gửi tới thành viên tổ chức và có giới hạn gửi rất thấp ([tài liệu Supabase](https://supabase.com/docs/guides/auth/testing-auth-flows)). Không đưa `DATABASE_URL`, service role key hoặc địa chỉ AI vào Vercel. Mọi lệnh gọi dữ liệu đi qua Backend với access token của người dùng. Nếu AI chưa kết nối, DEMO và lịch sử đã lưu vẫn dùng được sau khi đăng nhập; danh sách model và LIVE cần AI.

Nguồn: [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Vercel SPA rewrites](https://vercel.com/kb/guide/why-is-my-deployed-project-giving-404), [Vercel environment variables](https://vercel.com/docs/environment-variables).
