# Quản lý phòng trọ

Web để chủ trọ nhập số điện/nước hàng tháng cho từng phòng, tự tính hóa đơn (tiền phòng + điện + nước + rác + các phí khác) và **công bố** cho người thuê xem qua một link riêng.

- **Chủ trọ**: đăng nhập bằng một mật khẩu, nhập số từng phòng (điện và nước lưu riêng, có thể nhập vào hai ngày khác nhau; có thể chụp ảnh đồng hồ để tự đọc số), công bố từng phòng hoặc tất cả, đánh dấu đã thu, gửi link qua Zalo.
- **Người thuê**: mở link riêng của phòng (`/p/<mã dài khó đoán>`), không cần đăng nhập. Chỉ thấy các tháng đã công bố, thuộc thời gian họ ở và đã tới ngày thu, có điện/nước giải thích dễ hiểu, biểu đồ 6 tháng, mã QR chuyển khoản; trang tự cập nhật khi tiền về.
- Giao diện tiếng Việt, ưu tiên điện thoại, có chế độ tối và đổi cỡ chữ.
- Next.js (App Router) + TypeScript + Tailwind CSS, database Neon Postgres.

## Deploy lên Vercel

1. Đưa thư mục này lên một repo GitHub (`git init`, `git add .`, `git commit`, rồi push).
2. Vào vercel.com → **Add New… → Project** → chọn repo vừa tạo → **Deploy** (chưa cần cấu hình gì ở bước này, lần đầu có thể báo lỗi thiếu database, bình thường).
3. Trong project trên Vercel: tab **Storage** → **Create Database** → chọn **Neon** (Postgres) → kết nối vào project. Vercel tự thêm biến `DATABASE_URL`.
4. Tab **Settings → Environment Variables**, thêm:
   - `ADMIN_PASSWORD`: mật khẩu đăng nhập của chủ trọ (đặt dài, khó đoán).
   - `SESSION_SECRET`: chuỗi ngẫu nhiên để ký phiên đăng nhập (tạo bằng `openssl rand -hex 32`).
   - Các biến tùy chọn khác (ngân hàng và VA, webhook SePay, Cron, giấu trang đăng nhập, đọc số đồng hồ bằng ảnh) được hướng dẫn ở các mục bên dưới.
5. Tab **Deployments** → **Redeploy** bản mới nhất.
6. Mở địa chỉ Vercel cấp (dạng `ten-du-an.vercel.app`), đăng nhập, rồi:
   - **Cài đặt**: nhập tên nhà trọ, ngày thu chi phí khác hằng tháng, giá điện, định mức và giá nước. Thông tin ngân hàng (mã VietQR như `VCB`, `MB`, `TCB`) không nhập ở đây mà đặt bằng biến môi trường `BANK_CODE`, xem mục SePay.
   - **Phòng**: sửa 9 phòng (tên, giá thuê, người thuê, số điện thoại, số người ở, ngày chốt, số điện/nước ban đầu, mức rác riêng từng phòng).
   - **Nhập số**: nhập điện, nước từng phòng → **Công bố** → gửi link cho người thuê.

Các bảng database và dữ liệu khởi tạo (9 phòng trống tên 101, 102, 103, 201, … 303 theo 3 tầng, mỗi tầng 3 phòng; phí rác và wifi) được tạo tự động ở lần mở web đầu tiên, không cần chạy lệnh migration.

## Chạy thử trên máy

```bash
npm install
cp .env.example .env.local   # đặt ADMIN_PASSWORD (có thể để trống DATABASE_URL)
npm run dev
```

Không có `DATABASE_URL` thì dev dùng Postgres chạy ngay trong Node (PGlite), dữ liệu lưu ở thư mục `.data/`. Bản production (Vercel) bắt buộc có `DATABASE_URL`.

```bash
npm run typecheck   # kiểm tra kiểu
npm test            # test tính tiền, khớp SePay, đọc số đồng hồ và toàn bộ luồng với Postgres thật
```

## Thanh toán qua SePay (mỗi phòng một tài khoản VA)

Mỗi phòng có một tài khoản định danh (VA) riêng của SePay. Người thuê chuyển khoản vào VA của phòng mình, nên dù họ sửa nội dung chuyển khoản thì tiền vẫn về đúng phòng. Không còn dùng tài khoản chung. Phòng nào chưa khai báo VA thì trang người thuê không hiện mã QR.

1. Tại my.sepay.vn, kết nối ngân hàng (loại hỗ trợ VA) rồi tạo một tài khoản VA cho từng phòng.
2. Trên Vercel đặt biến môi trường:
   - `BANK_CODE`: mã VietQR của ngân hàng (ví dụ `BIDV`, `MB`, `OCB`).
   - `BANK_HOLDER`: tên chủ tài khoản (tùy chọn, hiện trên trang người thuê).
   - Mỗi phòng một biến `VA_<tên phòng>` chứa số VA. Tên phòng bỏ chữ "Phòng" và dấu: phòng "Phòng 101" hoặc "101" thì `VA_101`, phòng "Phòng A2" thì `VA_A2`. Ví dụ `VA_101=96247XXXX101`.
   - `SEPAY_API_KEY`: khóa bí mật của webhook (bước 3).
3. Tại SePay tạo webhook: sự kiện **Có tiền vào**, URL `https://<tên-miền-của-bạn>/api/sepay`, kiểu chứng thực **API Key** với đúng khóa ở bước 2, kiểu nội dung JSON. Tắt tùy chọn "bỏ qua nếu không có mã thanh toán" nếu có.
4. Redeploy sau khi thêm hoặc đổi biến môi trường.

Cách ghi nhận: webhook SePay gửi kèm `subAccount` (số VA nhận tiền). Hệ thống tìm phòng có VA đó, chọn hóa đơn cũ nhất của phòng còn khoản chờ thu, rồi chọn đợt thu theo số tiền: đúng số còn thiếu của tiền trọ thì tính tiền trọ, đúng số điện, nước, phí khác thì tính khoản đó, còn lại chia cho điện, nước, phí khác trước rồi đến tiền trọ. Đủ tiền thì tự đánh dấu đã thu. Tiền thừa không tự chuyển sang tháng sau.
Giao dịch vào VA lạ, hoặc VA của phòng không còn khoản nào chờ thu, được liệt kê ở trang Tổng quan (mục "chưa khớp") để bạn đối chiếu và đánh dấu thủ công. Mỗi giao dịch SePay chỉ được ghi một lần (chống gọi trùng).
Trang Tổng quan cảnh báo các phòng đang thuê mà chưa có biến `VA_...`.

### QR gộp và tự cập nhật thanh toán

- Mỗi đợt thu có một mã QR riêng với số tiền còn thiếu. Khi tiền trọ và chi phí khác đều đã công bố mà cả hai cùng chưa đóng, trang người thuê hiện **một mã QR gộp** cho tổng hai đợt. Tiền chuyển theo QR gộp được chia cho chi phí khác (đến hạn trước) rồi đến tiền trọ. Đã đóng xong một đợt thì đợt còn lại hiện QR riêng.
- Khi hóa đơn chưa đóng đủ, trang người thuê cứ 10 giây hỏi trạng thái một lần (chỉ khi đang mở trang). Hễ tiền về hoặc chủ trọ đánh dấu đã thu thì trang tự tải lại và báo "Đã nhận đủ tiền" hoặc "Đã nhận được một khoản thanh toán".
- Dưới mã QR có nút **Kiểm tra thanh toán** để người thuê tự bấm kiểm tra ngay.
- Việc hỏi trạng thái dùng `GET /api/p/<mã link>/status`, chỉ đọc, chỉ trả lời khi biết link riêng của phòng.

## Đọc số đồng hồ bằng ảnh (tùy chọn)

Ở trang **Nhập số**, thay vì gõ tay, chủ trọ chụp ảnh đồng hồ điện hoặc nước để hệ thống tự điền số cuối.

1. Chọn một trong hai nhà cung cấp (đều có gói miễn phí) và đặt biến môi trường trên Vercel. Khóa chỉ nằm ở máy chủ, trình duyệt không thấy.
   - **Gemini** (tạo khóa ở aistudio.google.com, mục Get API key):
     - `GEMINI_API_KEY`: khóa API.
     - `GEMINI_MODEL`: tên mô hình (tùy chọn, mặc định `gemini-3.8-flash`). Muốn nhanh và rẻ hơn thì thử `gemini-3.5-flash-lite`.
   - **Groq** (tạo khóa ở console.groq.com):
     - `GROQ_API_KEY`: khóa API.
     - `GROQ_MODEL`: tên mô hình thị giác (tùy chọn, mặc định `qwen/qwen3.8-27b`).
   - Có `GEMINI_API_KEY` thì hệ thống dùng Gemini (dù có `GROQ_API_KEY` hay không); chỉ có `GROQ_API_KEY` thì dùng Groq. Muốn quay lại Groq thì xóa `GEMINI_API_KEY`.
   - Hạn mức miễn phí và mô hình nào được dùng miễn phí tùy tài khoản và thay đổi theo thời gian, xem trong Google AI Studio hoặc console.groq.com.
2. Redeploy. Không đặt khóa nào thì chức năng chụp báo "chưa cấu hình" và bạn vẫn nhập tay bình thường.

Cách hoạt động:

- Bấm nút chụp ở ô điện hoặc nước: camera mở toàn màn hình có khung ngắm vuông, căn mặt đồng hồ vừa khung rồi chụp. Trình duyệt không cho mở camera trong trang thì dùng camera mặc định của máy. Nút **Flash** ở góc dưới bên trái bật/tắt đèn pin để chụp nơi thiếu sáng; đèn chỉ bật được trên máy và trình duyệt hỗ trợ (thường là Chrome trên Android, iPhone thường không), không hỗ trợ thì bấm sẽ có gợi ý.
- Ảnh được cắt đúng vùng trong khung, thu nhỏ tối đa 1600px, gửi tới `/api/meter-read` (chỉ chủ trọ đã đăng nhập dùng được) rồi chuyển cho Gemini hoặc Groq đọc. Hệ thống không lưu ảnh.
- Đồng hồ điện: lấy hàng số lớn phía trên (kWh, có chữ số thập phân). Đồng hồ nước cơ: chỉ lấy các chữ số đen (số khối nguyên), bỏ chữ số đỏ.
- Số đọc được chỉ **điền vào ô số cuối**, bạn vẫn phải kiểm tra rồi bấm lưu. Khi mô hình không chắc, số được đánh dấu để bạn soát lại. Dưới ảnh có dòng "Gemini (hoặc Groq) đọc ra chuỗi số: …" cho biết nhà cung cấp nào vừa đọc và chuỗi số thô, để đối chiếu với đồng hồ.
- Cảnh báo khi mức dùng bất thường (gấp từ 4 lần kỳ trước và chênh đáng kể, hoặc từ 3.000 kWh / 300 m³ trở lên); với mức gấp nhiều lần kỳ trước, nút lưu đổi thành "Lưu dù sao".
- Hết hạn mức miễn phí, mạng chậm hoặc ảnh mờ thì có thông báo rõ và bạn nhập tay.

## Giấu trang đăng nhập (tùy chọn)

Đặt biến môi trường `ADMIN_LOGIN_PATH` là một chuỗi khó đoán (6-64 ký tự a-z, 0-9, `-`, `_`), ví dụ `vao-tro-k7x2`, rồi Redeploy.
Từ đó trang đăng nhập chỉ mở ở `https://<tên-miền>/vao-tro-k7x2`; `/login`, trang chủ và `/admin` (khi chưa đăng nhập) đều chuyển hướng người lạ sang một trang khác. Mặc định là một video YouTube, đổi bằng biến `HIDDEN_REDIRECT_URL` (địa chỉ phải bắt đầu bằng `http://` hoặc `https://`).
Hãy lưu đường dẫn này vào bookmark. Quên thì xem lại biến `ADMIN_LOGIN_PATH` trên Vercel.

## Quy tắc tính tiền

- **Điện** = (số cuối − số đầu) × giá điện/kWh.
- **Nước** theo số người: định mức = số người × số khối nước định mức cho mỗi người. Phần trong định mức tính giá rẻ, phần vượt tính giá cao.
- **Hai đợt thu riêng**:
  - *Tiền trọ* thu **trước**, vào ngày vào ở của từng phòng và lặp lại mỗi tháng vào đúng ngày đó (vào ở 01/11 thì thu ngay 01/11 tiền trọ kỳ 01/11 – 30/11, rồi 01/12 thu kỳ 01/12 – 31/12). Phòng thu 3 tháng một lần thì thu đủ 3 tháng ngay ngày vào ở, rồi cứ 3 tháng một lần. Công bố riêng, không cần số điện nước. *Điện, nước, phí khác* thu sau vào `fee_day` (mặc định ngày 6) của tháng kế tiếp. Trang người thuê và trang Tổng quan ghi rõ ngày thu và kỳ thuê của từng đợt. Mỗi thẻ tháng gom tiền trọ (thu đầu kỳ) và điện, nước của chính tháng đó: tiền trọ 3 tháng nằm ở thẻ của tháng bắt đầu kỳ thuê (vào ở 01/11 thì ở thẻ "Tháng 11/2026", ghi kỳ thuê 01/11 – 31/01).
  - *Chi phí khác* (điện, nước, phí, phát sinh) thu một ngày cố định hằng tháng, đặt ở Cài đặt (mặc định ngày 6; là ngày thu đầu tiên sau ngày chốt số).
  - Tiền trọ tự công bố đúng ngày thu (khi có người mở trang Tổng quan hoặc trang người thuê, và mỗi sáng nhờ Vercel Cron). Muốn bật Cron: thêm biến môi trường `CRON_SECRET` (chuỗi bất kỳ) trên Vercel rồi Redeploy. Chủ trọ vẫn công bố sớm hoặc hủy công bố tay được (công bố sớm thì người thuê vẫn chỉ thấy từ ngày thu), hệ thống không tự công bố lại phần đã hủy.
  - Mỗi đợt tự khớp SePay và đánh dấu đã thu; QR hiển thị riêng từng đợt hoặc gộp như mô tả ở mục SePay.
- **Người thuê thấy những tháng nào** (cả ở trang người thuê lẫn chế độ xem trước của chủ trọ): chỉ các đợt thu đã công bố, thuộc thời gian họ ở và đã tới ngày.
  - *Kỳ trước ngày vào ở* của người thuê hiện tại bị ẩn: chi phí khác của kỳ có ngày chốt số vào hoặc trước ngày vào ở (số chốt đúng ngày vào ở là số ban đầu của người mới), tiền trọ có kỳ thuê kết thúc trước ngày vào ở. Nhờ vậy hóa đơn của người thuê cũ không hiện khi phòng đổi người. Chủ trọ vẫn công bố được các kỳ này (chỉ là người thuê không thấy). Phòng chưa có ngày vào ở thì không ẩn kỳ nào.
  - *Đợt thu chưa tới* bị ẩn dù chủ trọ đã công bố sớm: tiền trọ hiện từ ngày thu, chi phí khác hiện từ tháng chốt số của kỳ.
  - Chỉ ẩn khi hiển thị, số liệu vẫn nằm trong database. Lần đầu mở web sau khi nâng cấp, hệ thống dọn một lần: hủy công bố các đợt đang bị ẩn (giữ nguyên số liệu và ngày đã thu), riêng tiền trọ chưa tới vẫn tự công bố đúng ngày thu.
- **Phí khác** (rác, wifi, gửi xe...): thêm/bớt trong Cài đặt; mỗi phòng bật/tắt và đặt mức riêng ở mục Phòng. Phí bằng 0 không hiện.
- **Khoản phát sinh** theo tháng, cho phép số âm để giảm trừ.
- Số đầu kỳ tự lấy từ số cuối kỳ trước. Hóa đơn lưu bản chụp giá: lưu Cài đặt sẽ áp giá mới ngay cho hóa đơn tháng hiện tại chưa thu tiền, còn hóa đơn tháng cũ và hóa đơn đã thu giữ nguyên giá cũ.
- Sửa số hoặc khoản phát sinh của hóa đơn đã công bố thì hóa đơn tự về "chưa công bố" để bạn kiểm tra rồi công bố lại.

## Bảo mật

- Mọi trang và mọi thao tác ghi của chủ trọ đều kiểm tra phiên đăng nhập (cookie httpOnly có chữ ký).
- Đăng nhập sai 5 lần trong 15 phút từ một địa chỉ IP sẽ bị khóa tạm.
- Link người thuê là mã ngẫu nhiên 128 bit, chỉ đọc, không cho công cụ tìm kiếm lập chỉ mục. Khi người thuê trả phòng hoặc đổi người, bấm **Tạo lại link** ở mục Phòng để link cũ không dùng được nữa.

## Gửi link qua Zalo

Nút "Gửi qua Zalo" sao chép sẵn tin nhắn rồi mở khung chat Zalo của số điện thoại đã lưu (`https://zalo.me/84<số bỏ số 0 đầu>`), bạn dán và gửi. Cần số đó có Zalo và cho phép tìm bằng số điện thoại.

## Chế độ tối và cỡ chữ

Cả trang chủ trọ lẫn trang người thuê có hai nút nhỏ:

- **Giao diện sáng/tối**: lần đầu theo cài đặt của máy, bấm để đổi và trình duyệt nhớ lựa chọn.
- **Aa (cỡ chữ)**: bấm lần lượt qua 3 mức vừa, lớn, rất lớn, hữu ích cho người lớn tuổi; trình duyệt nhớ lựa chọn cho lần sau.

Cả hai lựa chọn lưu ngay trên từng thiết bị, không cần đăng nhập.

## Cài lên màn hình điện thoại (PWA)

Mở web trên Chrome Android → menu → **Thêm vào màn hình chính**. Web mở toàn màn hình như một app.
