type AuthFailure = { code?: string; status?: number };

export function signupErrorMessage(error: AuthFailure): string {
  if (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit' || error.status === 429) {
    return 'Supabase đang giới hạn yêu cầu. Nếu đã đăng ký, hãy kiểm tra email xác nhận (cả Spam) và chờ trước khi thử lại.';
  }
  if (error.code === 'email_address_not_authorized') {
    return 'Dự án chưa cấu hình gửi email xác nhận tới địa chỉ này. Quản trị viên cần thiết lập SMTP riêng.';
  }
  if (error.code === 'weak_password') return 'Mật khẩu chưa đạt yêu cầu bảo mật của Supabase.';
  if (error.code === 'email_address_invalid') return 'Địa chỉ email không được Supabase chấp nhận.';
  if (error.code === 'signup_disabled' || error.code === 'email_provider_disabled') {
    return 'Đăng ký email đang bị tắt trong Supabase Auth.';
  }
  return 'Không tạo được tài khoản. Kiểm tra email, mật khẩu rồi thử lại.';
}

export function signinErrorMessage(error: AuthFailure): string {
  if (error.code === 'email_not_confirmed') {
    return 'Tài khoản chưa xác nhận email. Hãy mở thư xác nhận (kiểm tra cả Spam) trước khi đăng nhập.';
  }
  if (error.code === 'over_request_rate_limit' || error.status === 429) {
    return 'Có quá nhiều lần đăng nhập. Hãy chờ một lúc rồi thử lại.';
  }
  return 'Không đăng nhập được. Kiểm tra email và mật khẩu.';
}
