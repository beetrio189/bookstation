import { HttpStatus } from '@nestjs/common';

export interface ErrorDefinition {
  code: number;
  status: HttpStatus;
  message: string;
}

/**
 * 1xxx: lỗi chung, 2xxx: tài khoản, 3xxx: quản trị, 4xxx: cấp gói hội viên cho NXB, 5xxx: sách, 6xxx: khảo sát. Module mới dùng dải tiếp theo.
 *
 * Quy ước với FE: phân loại lỗi theo `status`, không theo dải `code`.
 * - 429, 5xx (và khi không có response): lỗi hệ thống. FE hiện toast góc
 *   phải với `message`, màn không tự xử lý (frontend/src/lib/api.ts).
 * - 4xx còn lại: lỗi nghiệp vụ. Màn tự hiện lỗi theo `code` (dưới form,
 *   đổi trạng thái màn...).
 * Vì vậy khi thêm lỗi mới: lỗi do người dùng/dữ liệu gửi lên thì dùng 4xx
 * (trừ 429), đừng dùng 5xx; 429 chỉ dành cho rate limit.
 */
export const ERRORS = {
  VALIDATION_ERROR: {
    code: 1000,
    status: HttpStatus.BAD_REQUEST,
    message: 'Dữ liệu không hợp lệ',
  },
  UNAUTHENTICATED: {
    code: 1001,
    status: HttpStatus.UNAUTHORIZED,
    message: 'Bạn chưa đăng nhập',
  },
  FORBIDDEN: {
    code: 1002,
    status: HttpStatus.FORBIDDEN,
    message: 'Bạn không có quyền thực hiện thao tác này',
  },
  NOT_FOUND: {
    code: 1003,
    status: HttpStatus.NOT_FOUND,
    message: 'Không tìm thấy dữ liệu',
  },
  TOO_MANY_REQUESTS: {
    code: 1004,
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau',
  },
  INTERNAL_ERROR: {
    code: 1005,
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Đã có lỗi xảy ra, vui lòng thử lại sau',
  },
  SERVICE_UNAVAILABLE: {
    code: 1006,
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Hệ thống đang tạm thời gián đoạn, vui lòng thử lại sau',
  },
  // PATCH không có trường nào để sửa (chỉ có note hoặc body rỗng)
  NOTHING_TO_UPDATE: {
    code: 1007,
    status: HttpStatus.BAD_REQUEST,
    message: 'Chưa sửa trường nào',
  },

  EMAIL_ALREADY_EXISTS: {
    code: 2000,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản đã tồn tại',
  },
  INVALID_CREDENTIALS: {
    code: 2001,
    status: HttpStatus.UNAUTHORIZED,
    message: 'Email hoặc mật khẩu không đúng',
  },
  EMAIL_NOT_VERIFIED: {
    code: 2002,
    status: HttpStatus.FORBIDDEN,
    message: 'Vui lòng xác nhận email trước khi đăng nhập',
  },
  ACCOUNT_LOCKED: {
    code: 2003,
    status: HttpStatus.FORBIDDEN,
    message: 'Tài khoản của bạn đã bị khóa',
  },
  INVALID_TOKEN: {
    code: 2004,
    status: HttpStatus.BAD_REQUEST,
    message: 'Liên kết không hợp lệ hoặc đã hết hạn',
  },
  WRONG_PASSWORD: {
    code: 2005,
    status: HttpStatus.BAD_REQUEST,
    message: 'Mật khẩu hiện tại không đúng',
  },
  PASSWORD_NOT_SET: {
    code: 2006,
    status: HttpStatus.BAD_REQUEST,
    message: 'Tài khoản này chưa có mật khẩu.',
  },
  GOOGLE_AUTH_FAILED: {
    code: 2007,
    status: HttpStatus.UNAUTHORIZED,
    message: 'Đăng nhập Google không thành công, vui lòng thử lại',
  },
  SAME_PASSWORD: {
    code: 2008,
    status: HttpStatus.BAD_REQUEST,
    message: 'Mật khẩu mới phải khác với mật khẩu đã sử dụng trước đó',
  },
  PASSWORD_PWNED: {
    code: 2009,
    status: HttpStatus.BAD_REQUEST,
    message:
      'Mật khẩu này đã xuất hiện trong các vụ rò rỉ dữ liệu (theo HaveIBeenPwned), vui lòng chọn mật khẩu khác',
  },
  EMAIL_ALREADY_VERIFIED: {
    code: 2010,
    status: HttpStatus.CONFLICT,
    message:
      'Email này đã được xác minh. Nếu quên mật khẩu, hãy chuyển qua Quên mật khẩu',
  },
  // public_id không do BE cấp cho user này, đã dùng hoặc đã quá 1 giờ
  INVALID_AVATAR: {
    code: 2011,
    status: HttpStatus.BAD_REQUEST,
    message: 'Ảnh đại diện không hợp lệ hoặc đã hết hạn, hãy tải ảnh lên lại',
  },

  PUBLISHER_ALREADY_LOCKED: {
    code: 3000,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản nhà xuất bản này đang bị khóa',
  },
  PUBLISHER_NOT_LOCKED: {
    code: 3001,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản nhà xuất bản này không bị khóa',
  },
  // Tài khoản đích (NXB, biên tập viên) đang bị khóa, khác ACCOUNT_LOCKED là chính người gọi bị khóa
  TARGET_ACCOUNT_LOCKED: {
    code: 3002,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản này đang bị khóa',
  },
  PASSWORD_RESET_LIMIT: {
    code: 3003,
    status: HttpStatus.TOO_MANY_REQUESTS,
    message:
      'Đã quá số lần đặt lại mật khẩu trong ngày, vui lòng thử lại sau 24 tiếng',
  },
  // Thời hạn không nằm trong danh sách nhân viên kinh doanh cài (settings plan_duration_months)
  PLAN_DURATION_NOT_ALLOWED: {
    code: 3018,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời hạn này không còn được dùng, hãy tải lại trang',
  },
  // Trùng cặp (tên gói, thời hạn)
  PLAN_ALREADY_EXISTS: {
    code: 3004,
    status: HttpStatus.CONFLICT,
    message: 'Gói này với thời hạn này đã tồn tại',
  },
  // Gói Free (duration 'infinity') luôn miễn phí và không xóa được
  FREE_PLAN_PRICE_LOCKED: {
    code: 3006,
    status: HttpStatus.CONFLICT,
    message: 'Gói Free không được trên 0 đồng',
  },
  FREE_PLAN_NOT_DELETABLE: {
    code: 3007,
    status: HttpStatus.CONFLICT,
    message: 'Không được xóa gói Free',
  },
  // Trùng tên (không phân biệt hoa thường, dấu) hoặc trùng slug
  GENRE_ALREADY_EXISTS: {
    code: 3008,
    status: HttpStatus.CONFLICT,
    message: 'Thể loại đã tồn tại',
  },
  // Số biên tập viên đã bằng editor_limit của gói hiện tại (kể cả vừa hạ gói)
  EDITOR_LIMIT_REACHED: {
    code: 3009,
    status: HttpStatus.CONFLICT,
    message:
      'Đã đạt số biên tập viên tối đa của gói hiện tại, hãy nâng gói để thêm biên tập viên',
  },
  // Sửa gói trả phí thành 0 đ
  PLAN_PRICE_TOO_LOW: {
    code: 3010,
    status: HttpStatus.BAD_REQUEST,
    message: 'Giá phải lớn hơn 0',
  },
  PUBLISHER_ALREADY_SUSPENDED: {
    code: 3011,
    status: HttpStatus.CONFLICT,
    message: 'Nhà xuất bản này đang bị đình chỉ',
  },
  PUBLISHER_NOT_SUSPENDED: {
    code: 3012,
    status: HttpStatus.CONFLICT,
    message: 'Nhà xuất bản này không bị đình chỉ',
  },
  // public_id logo/banner không do BE cấp cho NXB này, đã dùng hoặc đã quá 1 giờ
  INVALID_LOGO: {
    code: 3013,
    status: HttpStatus.BAD_REQUEST,
    message: 'Logo không hợp lệ hoặc đã hết hạn, hãy tải ảnh lên lại',
  },
  INVALID_BANNER: {
    code: 3014,
    status: HttpStatus.BAD_REQUEST,
    message: 'Banner không hợp lệ hoặc đã hết hạn, hãy tải ảnh lên lại',
  },
  // Hai request đổi tên cùng lúc sinh trùng slug (DB báo unique)
  PUBLISHER_SLUG_CONFLICT: {
    code: 3015,
    status: HttpStatus.CONFLICT,
    message: 'Đường dẫn nhà xuất bản vừa bị trùng, hãy thử lưu lại',
  },

  READER_ALREADY_LOCKED: {
    code: 3016,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản độc giả này đang bị khóa',
  },
  READER_NOT_LOCKED: {
    code: 3017,
    status: HttpStatus.CONFLICT,
    message: 'Tài khoản độc giả này không bị khóa',
  },
  // startsAt trễ hơn 5 phút so với giờ server (trễ ít hơn thì tính là bắt đầu ngay)
  SUBSCRIPTION_START_IN_PAST: {
    code: 4000,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm bắt đầu không được ở quá khứ',
  },
  // planId không còn (khác 404 chung là không có NXB)
  PLAN_NOT_FOUND: {
    code: 4001,
    status: HttpStatus.NOT_FOUND,
    message: 'Gói không tồn tại, hãy tải lại danh sách gói',
  },
  // Gói Free không cấp; NXB không có kỳ nào thì tự là Free
  PLAN_NOT_GRANTABLE: {
    code: 4002,
    status: HttpStatus.BAD_REQUEST,
    message: 'Không cấp được gói Free',
  },
  // Hủy gói không ở trạng thái scheduled (đang chạy, đã hết, đã hủy)
  SUBSCRIPTION_NOT_CANCELLABLE: {
    code: 4003,
    status: HttpStatus.CONFLICT,
    message: 'Chỉ hủy được gói chưa bắt đầu',
  },
  // Mỗi NXB tối đa 1 gói hẹn (chưa bắt đầu)
  SCHEDULED_SUBSCRIPTION_EXISTS: {
    code: 4004,
    status: HttpStatus.CONFLICT,
    message: 'Nhà xuất bản đã có một gói hẹn trước',
  },
  // Sửa gói đã kết thúc (ended) hoặc đã hủy (cancelled)
  SUBSCRIPTION_NOT_EDITABLE: {
    code: 4005,
    status: HttpStatus.CONFLICT,
    message: 'Không sửa được gói đã kết thúc hoặc đã hủy',
  },
  // endsAt trễ hơn 5 phút so với giờ server (trễ ít hơn thì tính là kết thúc ngay)
  SUBSCRIPTION_END_IN_PAST: {
    code: 4006,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm kết thúc không được ở quá khứ',
  },
  // Sau khi tính mốc mới, kết thúc không sau bắt đầu
  SUBSCRIPTION_END_BEFORE_START: {
    code: 4007,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu',
  },

  // 5xxx: sách. Số sách đã bằng book_limit của gói hiện tại (kể cả vừa hạ gói)
  BOOK_LIMIT_REACHED: {
    code: 5000,
    status: HttpStatus.CONFLICT,
    message:
      'Đã đạt giới hạn số sách của gói hiện tại, liên hệ nhà xuất bản để nâng gói',
  },
  GENRE_NOT_FOUND: {
    code: 5001,
    status: HttpStatus.BAD_REQUEST,
    message: 'Có thể loại không tồn tại, hãy tải lại danh sách thể loại',
  },
  // public_id không do BE cấp cho NXB này, đã dùng hoặc đã quá 1 giờ
  INVALID_COVER: {
    code: 5002,
    status: HttpStatus.BAD_REQUEST,
    message: 'Ảnh bìa không hợp lệ hoặc đã hết hạn, hãy tải ảnh lên lại',
  },
  // Hai request cùng lúc sinh trùng slug (DB báo unique)
  BOOK_SLUG_CONFLICT: {
    code: 5003,
    status: HttpStatus.CONFLICT,
    message: 'Đường dẫn sách vừa bị trùng, hãy thử lưu lại',
  },
  // Mỗi độc giả một đánh giá cho mỗi sách; muốn đổi thì sửa đánh giá cũ
  REVIEW_ALREADY_EXISTS: {
    code: 5004,
    status: HttpStatus.CONFLICT,
    message: 'Bạn đã đánh giá sách này rồi',
  },
  // Sách có thật nhưng độc giả không xem được: NXB bị đình chỉ hoặc sách bị ẩn
  BOOK_HIDDEN: {
    code: 5005,
    status: HttpStatus.NOT_FOUND,
    message: 'NXB sách này đã bị đình chỉ, hoặc sách đang bị ẩn.',
  },
  BOOK_ALREADY_HIDDEN: {
    code: 5006,
    status: HttpStatus.CONFLICT,
    message: 'Sách này đang bị ẩn',
  },
  BOOK_NOT_HIDDEN: {
    code: 5007,
    status: HttpStatus.CONFLICT,
    message: 'Sách này không bị ẩn',
  },
  // Lời bình có từ trong banned_words (không nói từ nào)
  REVIEW_COMMENT_BLOCKED: {
    code: 5008,
    status: HttpStatus.BAD_REQUEST,
    message: 'Lời bình chứa từ ngữ không phù hợp',
  },
  // KDV xóa đánh giá chỉ có sao mà chọn OFFENSIVE/HATE (không có lời bình để gán nhãn)
  REVIEW_NO_COMMENT: {
    code: 5009,
    status: HttpStatus.BAD_REQUEST,
    message: 'Đánh giá này không có lời bình để phân loại',
  },
  SURVEY_START_IN_PAST: {
    code: 6000,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm bắt đầu không được ở quá khứ',
  },
  SURVEY_END_BEFORE_START: {
    code: 6001,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu',
  },
  SURVEY_ALREADY_HIDDEN: {
    code: 6002,
    status: HttpStatus.CONFLICT,
    message: 'Khảo sát này đang bị ẩn',
  },
  SURVEY_NOT_HIDDEN: {
    code: 6003,
    status: HttpStatus.CONFLICT,
    message: 'Khảo sát này không bị ẩn',
  },
  // Sửa khảo sát gửi id câu hỏi không thuộc khảo sát này (đề đã đổi ở tab khác…)
  SURVEY_QUESTION_NOT_FOUND: {
    code: 6004,
    status: HttpStatus.BAD_REQUEST,
    message: 'Câu hỏi không thuộc khảo sát này, hãy tải lại',
  },
  SURVEY_END_IN_PAST: {
    code: 6005,
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời điểm kết thúc không được ở quá khứ',
  },
  SURVEY_ENDED: {
    code: 6006,
    status: HttpStatus.CONFLICT,
    message: 'Khảo sát đã kết thúc',
  },
  SURVEY_ALREADY_ANSWERED: {
    code: 6007,
    status: HttpStatus.CONFLICT,
    message: 'Bạn đã gửi phiếu cho khảo sát này',
  },
  // Câu hỏi đã đổi so với lúc FE tải (thiếu câu, câu không thuộc khảo sát, lựa chọn không còn)
  SURVEY_ANSWERS_OUTDATED: {
    code: 6008,
    status: HttpStatus.CONFLICT,
    message: 'Khảo sát vừa được cập nhật, hãy kiểm tra lại câu trả lời',
  },
  // Báo cáo chính mình hoặc đánh giá của mình
  REPORT_SELF: {
    code: 7000,
    status: HttpStatus.BAD_REQUEST,
    message: 'Bạn không thể báo cáo chính mình',
  },
  // Đủ 20 khiếu nại trong 24 giờ qua
  REPORT_DAILY_LIMIT: {
    code: 7001,
    status: HttpStatus.CONFLICT,
    message: 'Bạn đã gửi 20 báo cáo trong 24 giờ qua, hãy thử lại sau',
  },
  REPORT_ALREADY_CLOSED: {
    code: 7002,
    status: HttpStatus.CONFLICT,
    message: 'Khiếu nại này đã được đóng',
  },
  BANNED_WORDS_FILE_INVALID: {
    code: 8000,
    status: HttpStatus.BAD_REQUEST,
    message: 'Không đọc được file, hãy chọn file Excel .xlsx',
  },
  BANNED_WORDS_FILE_EMPTY: {
    code: 8001,
    status: HttpStatus.BAD_REQUEST,
    message: 'Cột A của file không có từ nào',
  },
  BANNED_WORDS_TOO_MANY: {
    code: 8002,
    status: HttpStatus.BAD_REQUEST,
    message: 'File có quá 2.000 từ, hãy tách thành nhiều file',
  },
  BANNED_WORDS_FILE_WRONG_TEMPLATE: {
    code: 8004,
    status: HttpStatus.BAD_REQUEST,
    message: 'Ô A1 phải là "Từ cấm", hãy điền theo file mẫu',
  },
} as const satisfies Record<string, ErrorDefinition>;
