import { Injectable, Logger } from '@nestjs/common';
import escapeHtml from 'escape-html';
import { Resend } from 'resend';
import { env } from '../../config';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import {
  AccountType,
  PlanSnapshot,
  RatingRecalculateProgress,
  FreePlanUsage,
} from './mail-queue.constants';

const buildLink = (path: string, userId: string, token: string) =>
  `${env.feUrl}/${path}?${new URLSearchParams({ uid: userId, token }).toString()}`;

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  publisher: 'nhà xuất bản',
  editor: 'biên tập viên',
  moderator: 'kiểm duyệt viên',
  sales: 'nhân viên kinh doanh',
};

// targetName đã là "<người viết> tại <tên sách>" với đánh giá
const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  [ReportTargetType.BOOKS]: 'sách',
  [ReportTargetType.BOOK_REVIEWS]: 'đánh giá của',
  [ReportTargetType.USERS]: 'độc giả',
  [ReportTargetType.PUBLISHERS]: 'nhà xuất bản',
};

const describeReportTarget = (type: ReportTargetType, name: string) =>
  `${REPORT_TARGET_LABELS[type]} <b>${escapeHtml(name)}</b>`;

const formatNumber = (value: number) => value.toLocaleString('vi-VN');

const formatDate = (value: Date) =>
  value.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

const formatDateTime = (value: Date) =>
  value.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

const describeFreeUsage = (usage: FreePlanUsage) => {
  const over =
    usage.bookCount > usage.freeBookLimit ||
    usage.editorCount > usage.freeEditorLimit;

  return `<p>Gói Free cho tối đa ${formatNumber(usage.freeBookLimit)} cuốn sách và ${formatNumber(usage.freeEditorLimit)} biên tập viên. Nhà xuất bản của bạn đang có ${formatNumber(usage.bookCount)} cuốn sách và ${formatNumber(usage.editorCount)} biên tập viên.</p>${
    over
      ? '<p>Sách và biên tập viên hiện có vẫn được giữ nguyên, nhưng bạn sẽ không thêm được sách hoặc biên tập viên mới cho tới khi gia hạn gói.</p>'
      : ''
  }`;
};

const describePlan = ({ name, price, bookLimit, editorLimit }: PlanSnapshot) =>
  `<b>${escapeHtml(name)}</b>: tối đa ${formatNumber(bookLimit)} cuốn sách, ` +
  `${formatNumber(editorLimit)} biên tập viên, giá ` +
  (price === 0 ? 'miễn phí' : `${formatNumber(price)} đ`);

interface MailMessage {
  to: string;
  subject: string;
  html: string;
  devNote: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend = env.resendApiKey
    ? new Resend(env.resendApiKey)
    : null;

  async sendVerificationEmail(
    to: string,
    userId: string,
    token: string,
  ): Promise<void> {
    const link = buildLink('verify-email', userId, token);
    const forgotPasswordLink = `${env.feUrl}/forgot-password`;

    await this.send({
      to,
      subject: 'Xác nhận tài khoản BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Bấm vào liên kết dưới đây để xác nhận tài khoản BookStation. Liên kết có hiệu lực trong 24 giờ.</p>
        <p><a href="${link}">Xác nhận tài khoản</a></p>
        <p>Nếu bạn không chắc chắn rằng email này do bạn gửi, hãy truy cập <a href="${forgotPasswordLink}">Quên mật khẩu</a> để tránh rủi ro bị chiếm tài khoản.</p>
      `,
      devNote: link,
    });
  }

  async sendPasswordResetEmail(
    to: string,
    userId: string,
    token: string,
  ): Promise<void> {
    const link = buildLink('reset-password', userId, token);

    await this.send({
      to,
      subject: 'Đặt lại mật khẩu BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Bấm vào liên kết dưới đây để đặt lại mật khẩu BookStation. Liên kết có hiệu lực trong 24 giờ.</p>
        <p><a href="${link}">Đặt lại mật khẩu</a></p>
        <p>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email.</p>
      `,
      devNote: link,
    });
  }

  async sendPasswordChangedEmail(to: string, changedAt: Date): Promise<void> {
    const forgotPasswordLink = `${env.feUrl}/forgot-password`;
    const time = changedAt.toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });

    await this.send({
      to,
      subject: 'Mật khẩu BookStation vừa được thay đổi',
      html: `
        <p>Chào bạn,</p>
        <p>Mật khẩu tài khoản BookStation của bạn vừa được thay đổi lúc ${time} (giờ Việt Nam). Mọi thiết bị đã bị đăng xuất.</p>
        <p>Nếu không phải bạn, hãy dùng chức năng <a href="${forgotPasswordLink}">Quên mật khẩu</a> ngay và liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `mật khẩu vừa được thay đổi lúc ${time}`,
    });
  }

  /**
   * Tài khoản do hệ thống cấp (NXB do kiểm duyệt viên/admin tạo, kiểm duyệt viên do
   * admin tạo): gửi email đăng nhập + mật khẩu, nhắc đổi mật khẩu ngay (chỉ nhắc).
   */
  sendAccountCredentialsEmail(
    to: string,
    accountType: AccountType,
    password: string,
  ): Promise<void> {
    const label = ACCOUNT_TYPE_LABELS[accountType];

    return this.sendCredentials(to, accountType, password, {
      subject: 'Tài khoản BookStation của bạn đã được tạo',
      intro: `Tài khoản ${label} BookStation của bạn đã được tạo.`,
      afterLogin: 'đăng nhập lần đầu',
      notRequested: 'Nếu bạn không yêu cầu tạo tài khoản',
    });
  }

  sendAccountPasswordResetEmail(
    to: string,
    accountType: AccountType,
    password: string,
    reason?: string,
  ): Promise<void> {
    const label = ACCOUNT_TYPE_LABELS[accountType];

    return this.sendCredentials(to, accountType, password, {
      subject: 'Mật khẩu BookStation của bạn đã được đặt lại',
      intro: `Mật khẩu tài khoản ${label} BookStation của bạn đã được đặt lại. Mật khẩu cũ không còn dùng được.`,
      afterLogin: 'đăng nhập',
      notRequested: 'Nếu bạn không yêu cầu đặt lại mật khẩu',
      reason,
    });
  }

  async sendAccountDeletedEmail(
    to: string,
    accountType: AccountType,
  ): Promise<void> {
    const label = ACCOUNT_TYPE_LABELS[accountType];

    await this.send({
      to,
      subject: `Tài khoản ${label} BookStation của bạn đã bị xóa`,
      html: `
        <p>Chào bạn,</p>
        <p>Tài khoản ${label} BookStation gắn với email <b>${escapeHtml(to)}</b> đã bị quản trị viên xóa. Bạn không còn đăng nhập được bằng tài khoản này.</p>
        <p>Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `tài khoản ${accountType} đã bị xóa`,
    });
  }

  /**
   * Báo NXB bị khóa: tài khoản NXB và mọi biên tập viên bị khóa, sách
   * và khảo sát vẫn hiện với độc giả. Lý do (escape HTML) ở cuối.
   */
  async sendPublisherLockedEmail(
    to: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Nhà xuất bản của bạn đã bị khóa trên BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Nhà xuất bản <b>${escapeHtml(publisherName)}</b> đã bị khóa trên BookStation. Tài khoản nhà xuất bản và mọi biên tập viên đã bị khóa và đăng xuất khỏi mọi thiết bị.</p>
        <p>Việc khóa không ảnh hưởng tới việc độc giả xem sách và khảo sát của nhà xuất bản.</p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `nhà xuất bản ${publisherName} bị khóa, lý do: ${reason}`,
    });
  }

  async sendPublisherUnlockedEmail(
    to: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    const loginLink = `${env.feUrl}/login`;

    await this.send({
      to,
      subject: 'Nhà xuất bản của bạn đã được mở khóa trên BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Nhà xuất bản <b>${escapeHtml(publisherName)}</b> đã được mở khóa trên BookStation. Tài khoản nhà xuất bản và các biên tập viên đã đăng nhập lại được.</p>
        <p><a href="${loginLink}">Đăng nhập BookStation</a></p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `nhà xuất bản ${publisherName} được mở khóa, lý do: ${reason}`,
    });
  }

  /** Báo NXB bị đình chỉ: độc giả không thấy sách và khảo sát, tài khoản không bị ảnh hưởng. */
  async sendPublisherSuspendedEmail(
    to: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Nhà xuất bản của bạn đã bị đình chỉ trên BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Nhà xuất bản <b>${escapeHtml(publisherName)}</b> đã bị đình chỉ trên BookStation. Độc giả tạm thời không thấy sách và khảo sát của nhà xuất bản. Việc đình chỉ không ảnh hưởng tới tài khoản.</p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `nhà xuất bản ${publisherName} bị đình chỉ, lý do: ${reason}`,
    });
  }

  async sendPublisherUnsuspendedEmail(
    to: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Nhà xuất bản của bạn đã được bỏ đình chỉ trên BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Nhà xuất bản <b>${escapeHtml(publisherName)}</b> đã được bỏ đình chỉ trên BookStation. Sách và khảo sát của nhà xuất bản hiển thị lại với độc giả.</p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `nhà xuất bản ${publisherName} được bỏ đình chỉ, lý do: ${reason}`,
    });
  }

  /** Báo độc giả bị khóa: không đăng nhập được, đánh giá cũ vẫn hiện. Lý do ở cuối. */
  async sendReaderLockedEmail(to: string, reason: string): Promise<void> {
    await this.send({
      to,
      subject: 'Tài khoản BookStation của bạn đã bị khóa',
      html: `
        <p>Chào bạn,</p>
        <p>Tài khoản BookStation gắn với email <b>${escapeHtml(to)}</b> đã bị khóa và đăng xuất khỏi mọi thiết bị. Bạn không đăng nhập được cho tới khi tài khoản được mở khóa.</p>
        <p>Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `độc giả bị khóa, lý do: ${reason}`,
    });
  }

  async sendReaderUnlockedEmail(to: string, reason: string): Promise<void> {
    const loginLink = `${env.feUrl}/login`;

    await this.send({
      to,
      subject: 'Tài khoản BookStation của bạn đã được mở khóa',
      html: `
        <p>Chào bạn,</p>
        <p>Tài khoản BookStation gắn với email <b>${escapeHtml(to)}</b> đã được mở khóa. Bạn đã đăng nhập lại được.</p>
        <p><a href="${loginLink}">Đăng nhập BookStation</a></p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `độc giả được mở khóa, lý do: ${reason}`,
    });
  }

  /** Báo độc giả bị xóa tài khoản: mọi đánh giá và câu trả lời khảo sát đã bị xóa theo */
  async sendReaderDeletedEmail(to: string, reason: string): Promise<void> {
    await this.send({
      to,
      subject: 'Tài khoản BookStation của bạn đã bị xóa',
      html: `
        <p>Chào bạn,</p>
        <p>Tài khoản BookStation gắn với email <b>${escapeHtml(to)}</b> đã bị quản trị viên xóa, cùng mọi đánh giá và câu trả lời khảo sát của bạn. Bạn không còn đăng nhập được bằng tài khoản này.</p>
        <p>Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `độc giả bị xóa, lý do: ${reason}`,
    });
  }

  /** Báo độc giả đánh giá của họ cho một sách đã bị kiểm duyệt viên xóa */
  async sendReviewDeletedEmail(
    to: string,
    bookTitle: string,
    reason: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Đánh giá của bạn trên BookStation đã bị xóa',
      html: `
        <p>Chào bạn,</p>
        <p>Đánh giá của bạn cho sách <b>${escapeHtml(bookTitle)}</b> đã bị kiểm duyệt viên xóa.</p>
        <p>Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ bookstationadmin@gmail.com.</p>
        <p>Lý do: ${escapeHtml(reason)}</p>
      `,
      devNote: `đánh giá sách ${bookTitle} bị xóa, lý do: ${reason}`,
    });
  }

  /** Xác nhận đã nhận khiếu nại, kèm lý do người gửi đã ghi */
  async sendReportReceivedEmail(
    to: string,
    targetType: ReportTargetType,
    targetName: string,
    description: string,
  ): Promise<void> {
    const target = describeReportTarget(targetType, targetName);

    await this.send({
      to,
      subject: 'BookStation đã nhận báo cáo của bạn',
      html: `
        <p>Chào bạn,</p>
        <p>Bạn đã gửi báo cáo về ${target}. Chúng tôi sẽ xem xét và báo kết quả cho bạn qua email.</p>
        <p>Nội dung bạn gửi: ${escapeHtml(description)}</p>
      `,
      devNote: `đã nhận báo cáo về ${targetType} ${targetName}`,
    });
  }

  /** Báo kết quả khiếu nại (đã xử lý / không vi phạm), không kèm ghi chú nội bộ */
  async sendReportClosedEmail(
    to: string,
    targetType: ReportTargetType,
    targetName: string,
    resolved: boolean,
  ): Promise<void> {
    const target = describeReportTarget(targetType, targetName);
    const result = resolved
      ? 'đã được xử lý'
      : 'đã được xem xét và chúng tôi không thấy vi phạm';

    await this.send({
      to,
      subject: 'Kết quả báo cáo của bạn trên BookStation',
      html: `
        <p>Chào bạn,</p>
        <p>Báo cáo của bạn về ${target} ${result}.</p>
        <p>Cảm ơn bạn đã giúp BookStation tốt hơn.</p>
      `,
      devNote: `báo cáo về ${targetType} ${targetName} ${resolved ? 'resolved' : 'dismissed'}`,
    });
  }

  /**
   * Admin đổi giá / hạn mức gói. Gói trả phí: báo gói NXB đang dùng (tên lúc mua)
   * đã được thay đổi, hạn mức hiện tại giữ đến hết kỳ. Gói Free: báo hạn mức mới.
   */
  async sendPlanUpdatedEmail(
    to: string,
    plan: PlanSnapshot,
    current?: { planName: string; periodEndsAt: Date },
  ): Promise<void> {
    const body = current
      ? `<p>Gói <b>${escapeHtml(current.planName)}</b> mà nhà xuất bản của bạn đang dùng đã được thay đổi thành gói ${describePlan(plan)}.</p>
        <p>Hạn mức gói hiện tại của bạn vẫn được giữ nguyên đến hết kỳ (ngày ${formatDate(current.periodEndsAt)}).</p>`
      : `<p>Chúng tôi vừa thay đổi gói ${describePlan(plan)}.</p>`;

    await this.send({
      to,
      subject: 'Gói hội viên BookStation đã được thay đổi',
      html: `
        <p>Chào bạn,</p>
        ${body}
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `gói ${plan.name} đã thay đổi (giá ${plan.price}, ${plan.bookLimit} sách, ${plan.editorLimit} biên tập viên)`,
    });
  }

  async sendPlanDeletedEmail(
    to: string,
    planName: string,
    periodEndsAt: Date,
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Gói hội viên BookStation của bạn đã ngừng cung cấp',
      html: `
        <p>Chào bạn,</p>
        <p>Gói <b>${escapeHtml(planName)}</b> mà nhà xuất bản của bạn đang dùng đã ngừng cung cấp trên BookStation.</p>
        <p>Hạn mức gói hiện tại của bạn vẫn được giữ nguyên đến hết kỳ (ngày ${formatDate(periodEndsAt)}). Sau đó bạn có thể chọn mua gói khác.</p>
        <p>Nếu có thắc mắc, hãy liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `gói ${planName} đã ngừng cung cấp`,
    });
  }

  /** Gói trả phí còn daysLeft ngày (mốc nhân viên kinh doanh cài) */
  async sendSubscriptionExpiringEmail(
    to: string,
    notice: FreePlanUsage & {
      planName: string;
      periodEndsAt: Date;
      daysLeft: number;
    },
  ): Promise<void> {
    await this.send({
      to,
      subject: `Gói hội viên BookStation còn ${notice.daysLeft} ngày`,
      html: `
        <p>Chào bạn,</p>
        <p>Gói <b>${escapeHtml(notice.planName)}</b> của nhà xuất bản bạn sẽ hết hạn lúc ${formatDateTime(notice.periodEndsAt)} (còn ${notice.daysLeft} ngày). Sau đó nhà xuất bản sẽ dùng gói Free.</p>
        ${describeFreeUsage(notice)}
        <p>Để gia hạn, hãy liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `gói ${notice.planName} còn ${notice.daysLeft} ngày`,
    });
  }

  /** Gói trả phí vừa hết hạn, NXB về Free (có gói hẹn bắt đầu muộn hơn thì báo luôn) */
  async sendSubscriptionExpiredEmail(
    to: string,
    notice: FreePlanUsage & {
      planName: string;
      endedAt: Date;
      next?: { planName: string; startsAt: Date };
    },
  ): Promise<void> {
    await this.send({
      to,
      subject: 'Gói hội viên BookStation đã hết hạn',
      html: `
        <p>Chào bạn,</p>
        <p>Gói <b>${escapeHtml(notice.planName)}</b> của nhà xuất bản bạn đã hết hạn lúc ${formatDateTime(notice.endedAt)}. Từ giờ nhà xuất bản dùng gói Free.</p>
        ${
          notice.next
            ? `<p>Gói <b>${escapeHtml(notice.next.planName)}</b> đã đăng ký sẽ bắt đầu lúc ${formatDateTime(notice.next.startsAt)}.</p>`
            : ''
        }
        ${describeFreeUsage(notice)}
        <p>Để gia hạn, hãy liên hệ bookstationadmin@gmail.com.</p>
      `,
      devNote: `gói ${notice.planName} đã hết hạn`,
    });
  }

  async sendRatingRecalculateAlertEmail(
    to: string,
    alert: {
      failedAt: Date;
      attempts: number;
      lastError: string;
      progress?: RatingRecalculateProgress;
    },
  ): Promise<void> {
    const failedAt = alert.failedAt.toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    const p = alert.progress;
    const progress = !p
      ? '<li>Lỗi trước khi ghi m, C mới: điểm sách chưa bị đổi.</li>'
      : `<li>Đang đổi m ${p.oldM} → ${p.m}, C ${p.oldC} → ${p.c}; đã sửa điểm ${formatNumber(p.updated)} sách.</li>` +
        (p.restored
          ? `<li>Đã trả m, C về ${p.oldM}, ${p.oldC}: lần chạy tuần sau sẽ tính lại điểm từ đầu.</li>`
          : `<li><b>Chưa trả được m, C về ${p.oldM}, ${p.oldC}.</b> Hãy sửa tay 2 dòng rating_m, rating_c trong bảng settings, nếu không điểm sách sẽ kẹt tới khi m hoặc C đổi.</li>`);

    await this.send({
      to,
      subject: '[BookStation] Job tính lại điểm sách bị lỗi',
      html: `
        <p>Chào bạn,</p>
        <p>Job tính lại điểm Bayes của sách (chạy mỗi tuần) đã lỗi ${alert.attempts} lần liên tiếp và dừng lại.</p>
        <ul>
          <li>Thời điểm dừng: ${failedAt} (giờ Việt Nam)</li>
          ${progress}
          <li>Lỗi gần nhất: ${escapeHtml(alert.lastError)}</li>
        </ul>
        <p>Hãy kiểm tra log của worker và Postgres.</p>
      `,
      devNote: `job tính lại điểm lỗi ${alert.attempts} lần${p ? `, trả m, C về cũ: ${p.restored ? 'được' : 'KHÔNG được'}` : ''}, lỗi gần nhất: ${alert.lastError}`,
    });
  }

  private async sendCredentials(
    to: string,
    accountType: AccountType,
    password: string,
    text: {
      subject: string;
      intro: string;
      afterLogin: string;
      notRequested: string;
      reason?: string;
    },
  ): Promise<void> {
    const loginLink = `${env.feUrl}/login`;

    await this.send({
      to,
      subject: text.subject,
      html: `
        <p>Chào bạn,</p>
        <p>${text.intro}</p>
        <p>Email đăng nhập: <b>${escapeHtml(to)}</b><br>Mật khẩu: <b>${escapeHtml(password)}</b></p>
        <p><a href="${loginLink}">Đăng nhập BookStation</a></p>
        <p><b>Vì lý do bảo mật, hãy đổi mật khẩu ngay sau khi ${text.afterLogin}</b> và xóa email này.</p>
        <p>${text.notRequested}, hãy liên hệ bookstationadmin@gmail.com.</p>
        ${text.reason ? `<p>Lý do: ${escapeHtml(text.reason)}</p>` : ''}
      `,
      // Chỉ in ra log khi chạy dev không có key Resend; production bắt buộc có key
      devNote: `${text.subject}: tài khoản ${accountType}, mật khẩu ${password}`,
    });
  }

  private async send({ to, subject, html, devNote }: MailMessage) {
    if (!this.resend) {
      this.logger.log(`Email to ${to}: ${devNote}`);
      return;
    }

    const { error } = await this.resend.emails.send({
      from: env.mailFrom as string,
      to,
      subject,
      html,
    });

    if (error) {
      throw new Error(`Resend: ${error.message}`);
    }
  }
}
