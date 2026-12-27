import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
fs.mkdirSync(BANK_DIR, { recursive: true });

function loadJson(name) {
  const fp = path.join(BANK_DIR, name);
  if (!fs.existsSync(fp)) return [];
  return JSON.parse(fs.readFileSync(fp, 'utf8'));
}

const toan = loadJson('toan.json');
const docHieu = loadJson('doc_hieu.json');
const khoaHoc = loadJson('khoa_hoc.json');
const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => q.id));

let nextId = 100001;
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

const PASSAGE_1 = `BỨC THƯ TRONG HỘP THIẾC
[1] Cuối tháng sáu, Phương về nhà bà nội để giúp dọn căn gác trước mùa mưa. Căn gác thấp, nóng và có mùi giấy cũ. Bà bảo cứ bỏ những hộp carton đã mục, nhưng giữ lại sách có tên ông nội. Khi kéo một chiếc vali khỏi góc tường, Phương thấy phía sau nó là một hộp thiếc nhỏ, nắp đã xỉn màu. Trên nắp không có tên, chỉ có ba vạch bút mực xanh đã nhòe.
[2] Trong hộp là mười hai lá thư, tất cả đều do một người ký tên “Hưng” viết cho ông nội. Phương biết chú Hưng là em trai út của bố. Trong trí nhớ của cô, chú sống ở miền Nam, vài năm mới về quê một lần và hầu như không nhắc chuyện cũ. Người lớn trong nhà cũng ít nói về quãng thời gian chú rời quê. Phương từng nghe một câu ngắn gọn từ họ hàng: “Nó bỏ đi vì cãi nhau với ông.” Câu ấy lâu dần trở thành toàn bộ câu chuyện trong đầu cô.
[3] Lá thư đầu tiên đề tháng 8 năm 2004. Hưng viết rằng đã tìm được việc ở một xưởng in, lương chưa cao nhưng đủ thuê phòng. Chú hỏi sức khỏe của bà, hỏi cây khế sau bếp còn ra quả không, rồi cuối thư viết: “Con biết bố chưa muốn nghe, nhưng con vẫn muốn nói rằng con không bỏ nhà để quên nhà.” Lá thư thứ hai được viết ba tháng sau. Chú kể đã gửi tiền về nhờ một người quen nhưng không biết ông có nhận hay không.
[4] Phương đọc nhanh hơn. Cô bắt đầu gạch dưới những câu có vẻ chứng minh rằng chú Hưng đã cố liên lạc. Ở lá thứ tư, Hưng viết: “Nếu bố không muốn trả lời thì con hiểu.” Ở lá thứ sáu: “Con đã viết địa chỉ mới ở ngoài phong bì.” Đến lá thứ tám, chú kể đã đứng ở đầu ngõ một buổi chiều nhưng không bước vào. Phương thấy bực thay cho chú. Cô nghĩ câu chuyện “bỏ nhà” rõ ràng đã được kể quá đơn giản.
[5] Bà nội lên gác mang nước. Thấy những lá thư trên sàn, bà ngồi xuống rất lâu rồi mới nói: “Con đọc thì đọc, nhưng đừng dùng thư để xử án.” Phương ngạc nhiên. Bà giải thích rằng những lá trong hộp đều là thư Hưng viết nhưng không gửi, hoặc viết xong rồi mang về sau này. Một số lá khác thực sự đã gửi thì không nằm ở đây. Ông nội từng nhận hai lá rồi trả lại nguyên phong bì. Cũng có lần ông nhờ người gọi Hưng về khi bà ốm, nhưng Hưng không về kịp.
[6] Phương nhìn lại những dòng mình vừa gạch dưới. Cô nhận ra mình đã đọc thư để tìm bằng chứng cho một kết luận mới, giống như trước đây cô từng tin vào một kết luận cũ chỉ vì nghe người khác kể. Những lá thư cho cô biết Hưng đã nghĩ gì khi viết; chúng không tự động cho biết ông nội đã đọc gì, hiểu gì hay vì sao hai người đều im lặng. Khoảng trống giữa hai phía vẫn còn nguyên.
[7] Bà kể thêm rằng ông nội rất nóng tính nhưng không phải lúc nào cũng cứng rắn như con cháu nhớ. Những năm cuối đời, ông từng hỏi bà xem Hưng có còn làm ở xưởng in không. Ông không gọi điện. Hưng cũng không gọi. Hai người giữ những câu hỏi của mình ở hai nơi khác nhau. “Có những chuyện,” bà nói, “không phải thiếu lời để nói, mà thiếu lúc người ta chịu nghe.”
[8] Lá cuối cùng trong hộp không có ngày. Giấy chỉ viết một nửa. Hưng kể đã có con trai và muốn một lần đưa cháu về ăn Tết. Câu cuối dừng ở giữa dòng: “Nếu bố vẫn giận, con sẽ...” Phần còn lại để trắng. Phương lật mặt sau, không có gì. Cô bỗng thấy khoảng trắng ấy khó chịu hơn cả những câu trách móc. Nó không cho cô biết Hưng đã định viết gì, cũng không cho biết vì sao chú dừng lại.
[9] Tối hôm đó, Phương gọi cho bố hỏi số của chú Hưng. Cô không kể ngay về hộp thư. Khi chú bắt máy, cô chỉ hỏi: “Ngày trước chú có từng về đầu ngõ rồi quay đi không?” Đầu dây bên kia im lặng một lúc. Chú nói có, rồi cười rất khẽ: “Bà kể à?” Phương nói cô tìm thấy mấy lá thư. Chú lại im lặng, lần này lâu hơn, rồi bảo: “Mấy lá đó không kể hết đâu.”
[10] Phương không thất vọng vì câu trả lời ấy. Cô đặt những lá thư theo thứ tự cũ, tháo các mảnh giấy mình đã kẹp để đánh dấu “bằng chứng”, rồi ghi bên ngoài hộp một dòng: “Thư của chú Hưng - cần hỏi thêm người liên quan.” Sáng hôm sau, cô mang hộp xuống cho bà. Bà không cất lại lên gác mà để nó trong ngăn tủ phòng khách. Phương hiểu rằng có lẽ điều quan trọng nhất những lá thư làm được không phải là kết thúc một câu chuyện, mà là buộc một câu chuyện tưởng đã xong phải mở ra lần nữa.`;

const PASSAGE_2 = `ÁNH SÁNG BAN ĐÊM KHÔNG CHỈ LÀ CHUYỆN SÁNG HAY TỐI
[1] Ánh sáng nhân tạo ban đêm giúp con người di lại, làm việc và tăng cảm giác an toàn. Tuy nhiên, khi ánh sáng xuất hiện ở nơi không cần thiết, vào thời điểm không phù hợp hoặc với đặc tính không phù hợp, nó có thể làm thay đổi môi trường sống của nhiều loài. Vì vậy, nghiên cứu về ánh sáng ban đêm không chỉ hỏi “có đèn hay không”, mà còn xem xét ánh sáng mạnh đến đâu, có thành phần bước sóng nào, chiếu theo hướng nào và kéo dài bao lâu.
[2] Một cách đo quen thuộc là độ rọi, thường tính bằng lux, biểu thị lượng ánh sáng nhìn thấy tới một bề mặt. Nhưng hai khu vực có cùng độ rọi chưa chắc tạo ra tác động sinh học giống nhau. Nguyên nhân là mắt và cơ quan cảm nhận ánh sáng của các loài không nhạy như nhau với mọi bước sóng. Vì vậy ngoài cường độ, quang phổ - tức phân bố năng lượng theo các bước sóng - cũng là một đặc tính quan trọng.
[3] Ánh sáng giàu thành phần bước sóng ngắn, thường được con người cảm nhận là trắng lạnh hoặc hơi xanh, có thể tác động mạnh tới một số cơ chế sinh học liên quan tới chu kỳ ngày - đêm. Tuy nhiên không thể kết luận đơn giản rằng cứ đổi sang ánh sáng “ấm” là mọi vấn đề được giải quyết. Nếu đèn ấm được lắp dày hơn, sáng hơn nhiều hoặc bật suốt đêm, tổng tác động vẫn có thể lớn. Do đó cần xem nhiều đặc tính cùng lúc thay vì chỉ đổi màu đèn.
[4] Côn trùng là một nhóm thường được nghiên cứu. Nhiều loài có xu hướng bay về nguồn sáng và có thể dành thời gian vòng quanh đèn thay vì kiếm ăn, giao phối hoặc di chuyển theo hướng bình thường. Điều này không chỉ ảnh hưởng tới bản thân côn trùng. Nếu côn trùng tập trung bất thường ở một vị trí, nguồn thức ăn của các loài khác cũng có thể thay đổi theo, làm tác động lan sang quan hệ sinh thái rộng hơn.
[5] Với chim, tác động phụ thuộc loài và bối cảnh. Một số loài di cư ban đêm có thể bị thu hút hoặc mất định hướng gần các nguồn sáng mạnh, đặc biệt trong điều kiện thời tiết làm giảm khả năng quan sát các tín hiệu tự nhiên. Ở đô thị, ánh sáng cũng có thể làm thay đổi thời điểm bắt đầu hót hoặc hoạt động của một số loài. Điều quan trọng là không biến những ví dụ này thành quy tắc tuyệt đối cho mọi loài chim.
[6] Thực vật cũng phản ứng với chu kỳ sáng - tối. Ở một số loài, thời lượng đêm là tín hiệu liên quan tới ra hoa, rụng lá hoặc bước vào trạng thái nghỉ. Một cây gần nguồn sáng ban đêm có thể nhận được tín hiệu khác cây cùng loài ở khu vực tối hơn. Tuy vậy mức phản ứng còn phụ thuộc cường độ, quang phổ, mùa và đặc điểm từng loài. Vì thế một quan sát ở một hàng cây chưa đủ để kết luận cho toàn bộ hệ thực vật đô thị.
[7] Hướng chiếu là một yếu tố thường bị bỏ qua. Hai đèn có cùng công suất nhưng một đèn được che chắn tốt, chỉ chiếu xuống mặt đường, có thể làm ánh sáng phát tán ra bầu trời và khu vực xung quanh ít hơn đèn không che. Điều này gợi ý rằng giảm tác động không nhất thiết đồng nghĩa với tắt toàn bộ đèn. Thiết kế chóa, chiều cao cột, góc chiếu và vị trí lắp đặt đều có thể thay đổi phần ánh sáng đi tới nơi không cần thiết.
[8] Thời gian hoạt động cũng có thể được quản lý. Ở nơi ít người qua lại sau một giờ nhất định, giảm độ sáng hoặc tắt bớt đèn có thể hạn chế thời lượng phơi sáng của môi trường. Cảm biến chuyển động là một lựa chọn khác: đèn chỉ tăng sáng khi có người hoặc phương tiện rồi giảm trở lại. Nhưng giải pháp này cần được kiểm tra để tránh bật tắt quá thường xuyên hoặc tạo vùng tối - sáng đột ngột gây khó chịu và mất an toàn.
[9] Đánh giá hiệu quả cần dữ liệu trước và sau khi thay đổi. Chỉ ghi nhận rằng một tuyến phố đã thay đèn là chưa đủ. Có thể đo độ rọi tại nhiều vị trí, ghi thời gian đèn hoạt động, kiểm tra quang phổ và theo dõi một số chỉ báo sinh học phù hợp. Nếu chỉ số môi trường cải thiện nhưng tai nạn hoặc cảm giác bất an tăng, phương án cũng cần được xem xét lại. Mục tiêu là giảm ánh sáng không cần thiết mà vẫn đáp ứng chức năng con người.
[10] Vì vậy, quản lý ánh sáng ban đêm hiệu quả không phải là cuộc lựa chọn đơn giản giữa “sáng” và “tối”. Nó là bài toán tối ưu nhiều biến: cường độ, quang phổ, hướng chiếu, thời gian, vị trí và nhu cầu sử dụng. Một biện pháp tốt ở công viên có thể không phù hợp với nút giao thông; một cấu hình hợp lý vào đầu buổi tối có thể không cần duy trì tới gần sáng. Khi các quyết định dựa trên bối cảnh và được theo dõi bằng dữ liệu, ánh sáng có thể phục vụ con người mà giảm bớt những tác động không chủ ý lên môi trường.`;

const dhItems = [
  // DH_01: Câu 1 - 10
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Y_chinh_Tieu_de',
    difficulty: 'M2',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Sự thay đổi quan trọng nhất trong cách Phương đọc các lá thư là gì?',
    options: [
      { id: 'A', text: 'Từ nghi ngờ các lá thư sang coi chúng là bằng chứng đầy đủ và tuyệt đối.' },
      { id: 'B', text: 'Từ dùng thư để củng cố một kết luận sang coi thư là nguồn thông tin cần được đặt cạnh lời kể của những người liên quan.' },
      { id: 'C', text: 'Từ quan tâm tới nội dung thư sang chỉ quan tâm tới hình thức bảo quản.' },
      { id: 'D', text: 'Từ muốn tìm hiểu chuyện cũ sang quyết định không đọc bất cứ tài liệu nào nữa.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc Đề Đọc hiểu ThinkLogic lần 4 không kèm bảng đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Chi_tiet',
    difficulty: 'M1',
    question_type: 'Dung_Sai_4_y',
    content: 'Xác định Đúng hoặc Sai cho từng nhận định sau:\na. Chú Hưng là em trai út của bố Phương.\nb. Cả mười hai lá thư trong hộp đều đã được gửi tới ông nội.\nc. Ông nội từng nhận hai lá thư rồi trả lại nguyên phong bì.\nd. Cuối truyện, Phương ghi chú rằng cần hỏi thêm người liên quan.',
    options: [
      { id: 'a', text: 'Chú Hưng là em trai út của bố Phương.' },
      { id: 'b', text: 'Cả mười hai lá thư trong hộp đều đã được gửi tới ông nội.' },
      { id: 'c', text: 'Ông nội từng nhận hai lá thư rồi trả lại nguyên phong bì.' },
      { id: 'd', text: 'Cuối truyện, Phương ghi chú rằng cần hỏi thêm người liên quan.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (4 ý Đúng/Sai). Nguồn gốc chưa kèm bảng đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Chi_tiet',
    difficulty: 'M1',
    question_type: 'Dien_dap_an_ngan',
    content: 'Trả lời bằng từ/cụm từ không quá 2 tiếng. Vật chứa mười hai lá thư mà Phương tìm thấy trên gác là gì?',
    options: null,
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Giới hạn: từ/cụm từ không quá 2 tiếng. Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Chi_tiet',
    difficulty: 'M2',
    question_type: 'Chon_nhieu_dap_an',
    content: 'Chọn các chi tiết trực tiếp cho thấy Phương đã thay đổi cách kiểm chứng thông tin, chứ không chỉ thay từ một kết luận cũ sang một kết luận mới.',
    options: [
      { id: 'A', text: 'Cô gạch dưới những câu có vẻ chứng minh chú Hưng đã cố liên lạc.' },
      { id: 'B', text: 'Cô thấy bực thay cho chú Hưng khi đọc các lá thư.' },
      { id: 'C', text: 'Cô nghĩ câu chuyện “bỏ nhà” đã được kể quá đơn giản.' },
      { id: 'D', text: 'Cô nhận ra thư chỉ cho biết Hưng đã nghĩ gì khi viết, không tự động cho biết ông nội đã đọc hay hiểu gì.' },
      { id: 'E', text: 'Cô tháo các mảnh giấy đánh dấu “bằng chứng” và ghi rằng cần hỏi thêm người liên quan.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (chọn nhiều đáp án). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Suy_luan_Ham_y',
    difficulty: 'M2',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Câu của bà “đừng dùng thư để xử án” ở đoạn [5] chủ yếu cảnh báo điều gì?',
    options: [
      { id: 'A', text: 'Không nên đọc thư riêng của người khác trong bất kỳ hoàn cảnh nào.' },
      { id: 'B', text: 'Không nên tin chữ viết tay vì có thể khó đọc.' },
      { id: 'C', text: 'Không nên dùng một nguồn tư liệu chưa đầy đủ để kết luận dứt khoát ai đúng ai sai.' },
      { id: 'D', text: 'Tốt nhất nên quên hoàn toàn chuyện cũ của gia đình.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Cau_truc_Doan',
    difficulty: 'M2',
    question_type: 'Keo_tha',
    content: 'Kéo và thả các thẻ thích hợp để hoàn thành quá trình thay đổi cách đọc của Phương.\nTin vào lời kể [[blank_1]] → tìm trong thư các [[blank_2]] cho kết luận mới → nhận ra còn nhiều [[blank_3]] → quyết định [[blank_4]] thêm người liên quan.',
    options: {
      wordBank: ['đơn giản', 'bằng chứng', 'khoảng trống', 'hỏi', 'trang trí', 'xé', 'giấu'],
    },
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (kéo thả 4 ô). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Chi_tiet',
    difficulty: 'M1',
    question_type: 'Dien_dap_an_ngan',
    content: 'Trả lời bằng từ/cụm từ không quá 2 tiếng. Người viết các lá thư trong hộp được Phương gọi là gì?',
    options: null,
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Giới hạn: từ/cụm từ không quá 2 tiếng. Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Cau_truc_Doan',
    difficulty: 'M2',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Chi tiết lá thư cuối dừng ở giữa câu có tác dụng trực tiếp nhất là gì?',
    options: [
      { id: 'A', text: 'Chứng minh Hưng quên hoàn toàn nội dung mình định viết.' },
      { id: 'B', text: 'Làm nổi bật một khoảng thông tin mà người đọc không thể tự suy đoán thành sự thật.' },
      { id: 'C', text: 'Cho thấy lá thư đã bị ai đó xé mất phần cuối.' },
      { id: 'D', text: 'Chứng minh ông nội đã đọc và phản đối nội dung lá thư.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Suy_luan_Ham_y',
    difficulty: 'M3',
    question_type: 'Chon_nhieu_dap_an',
    content: 'Chọn các nhận định phù hợp với thông điệp của truyện.',
    options: [
      { id: 'A', text: 'Một nguồn tư liệu có thể có giá trị nhưng vẫn không đủ để kể trọn một xung đột.' },
      { id: 'B', text: 'Đổi sang một kết luận mới chưa chắc là tiến bộ nếu người đọc vẫn chỉ tìm điều củng cố kết luận ấy.' },
      { id: 'C', text: 'Im lặng luôn đồng nghĩa với chấp nhận hoặc đồng ý.' },
      { id: 'D', text: 'Tư liệu đôi khi có giá trị nhất khi nó mở thêm câu hỏi và đối thoại.' },
      { id: 'E', text: 'Tài liệu viết không đáng tin nên tốt nhất không dùng để tìm hiểu quá khứ.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (chọn nhiều đáp án). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_01',
    passage_text: PASSAGE_1,
    topic: 'Danh_gia_Lap_luan',
    difficulty: 'M3',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Sau cuộc gọi ở đoạn [9], giả sử chú Hưng khẳng định: “Ngày ấy ông nội hoàn toàn có lỗi”, nhưng không đưa thêm tư liệu nào. Cách xử lý nào phù hợp nhất với sự thay đổi trong cách đọc của Phương?',
    options: [
      { id: 'A', text: 'Chấp nhận ngay vì chú Hưng là người trực tiếp tham gia câu chuyện.' },
      { id: 'B', text: 'Bác bỏ ngay vì lời kể của chú Hưng khác với câu chuyện Phương từng nghe từ họ hàng.' },
      { id: 'C', text: 'Xem lời của chú Hưng là một nguồn thông tin mới, rồi đối chiếu với các tư liệu và lời kể khác trước khi kết luận.' },
      { id: 'D', text: 'Dừng tìm hiểu vì sự tồn tại của các lời kể khác nhau chứng tỏ không thể biết thêm điều gì.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },

  // DH_02: Câu 11 - 20
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Y_chinh_Tieu_de',
    difficulty: 'M1',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Luận điểm trung tâm của bài đọc là gì?',
    options: [
      { id: 'A', text: 'Muốn bảo vệ sinh thái đô thị thì phải tắt toàn bộ đèn vào ban đêm.' },
      { id: 'B', text: 'Chỉ cần đổi mọi đèn sang màu ấm là có thể loại bỏ tác động sinh học.' },
      { id: 'C', text: 'Quản lý ánh sáng ban đêm cần xét đồng thời nhiều đặc tính của ánh sáng và bối cảnh sử dụng.' },
      { id: 'D', text: 'Độ rọi tính bằng lux đủ để dự đoán mọi tác động của ánh sáng lên sinh vật.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Chi_tiet',
    difficulty: 'M1',
    question_type: 'Dung_Sai_4_y',
    content: 'Xác định Đúng hoặc Sai cho từng nhận định sau:\na. Độ rọi có thể được biểu thị bằng đơn vị lux.\nb. Hai nơi có cùng độ rọi chắc chắn gây tác động sinh học giống nhau.\nc. Che chắn hướng chiếu có thể giảm phần ánh sáng đi tới nơi không cần thiết.\nd. Cảm biến chuyển động luôn là giải pháp tốt nhất và không cần kiểm tra thực tế.',
    options: [
      { id: 'a', text: 'Độ rọi có thể được biểu thị bằng đơn vị lux.' },
      { id: 'b', text: 'Hai nơi có cùng độ rọi chắc chắn gây tác động sinh học giống nhau.' },
      { id: 'c', text: 'Che chắn hướng chiếu có thể giảm phần ánh sáng đi tới nơi không cần thiết.' },
      { id: 'd', text: 'Cảm biến chuyển động luôn là giải pháp tốt nhất và không cần kiểm tra thực tế.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (4 ý Đúng/Sai). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Tu_vung_Ngu_canh',
    difficulty: 'M1',
    question_type: 'Dien_dap_an_ngan',
    content: 'Trả lời bằng từ/cụm từ không quá 2 tiếng. Hai đèn có cùng độ rọi nhưng phân bố năng lượng theo bước sóng khác nhau đang khác nhau ở đặc tính nào?',
    options: null,
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Giới hạn: từ/cụm từ không quá 2 tiếng. Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Chi_tiet',
    difficulty: 'M2',
    question_type: 'Chon_nhieu_dap_an',
    content: 'Chọn các yếu tố mà bài đọc trực tiếp xem là biến cần cân nhắc khi quản lý ánh sáng ban đêm.',
    options: [
      { id: 'A', text: 'Cường độ.' },
      { id: 'B', text: 'Quang phổ.' },
      { id: 'C', text: 'Hướng chiếu.' },
      { id: 'D', text: 'Thời gian hoạt động.' },
      { id: 'E', text: 'Màu sơn của cột đèn.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (chọn nhiều đáp án). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Danh_gia_Lap_luan',
    difficulty: 'M2',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Vì sao bài đọc cho rằng đổi sang đèn màu ấm chưa đủ để kết luận tác động sinh học sẽ giảm?',
    options: [
      { id: 'A', text: 'Vì quang phổ hoàn toàn không ảnh hưởng tới sinh vật.' },
      { id: 'B', text: 'Vì tác động còn phụ thuộc cường độ, mật độ bố trí và thời gian hoạt động của đèn.' },
      { id: 'C', text: 'Vì đèn màu ấm luôn phát nhiều bước sóng ngắn hơn đèn trắng lạnh.' },
      { id: 'D', text: 'Vì chỉ thời gian hoạt động mới quyết định tác động sinh học.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Cau_truc_Doan',
    difficulty: 'M2',
    question_type: 'Keo_tha',
    content: 'Kéo và thả các thẻ thích hợp để ghép biến quản lý với ví dụ tương ứng.\n[[blank_1]] → giảm độ sáng; [[blank_2]] → đổi thành phần bước sóng; [[blank_3]] → dùng chóa chỉ chiếu xuống; [[blank_4]] → tắt sớm hơn.',
    options: {
      wordBank: ['cường độ', 'quang phổ', 'hướng chiếu', 'thời gian', 'màu cột', 'chiều rộng đường'],
    },
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (kéo thả 4 ô). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Tu_vung_Ngu_canh',
    difficulty: 'M2',
    question_type: 'Dien_dap_an_ngan',
    content: 'Điền từ/cụm từ thích hợp không quá 2 tiếng vào chỗ trống. Nếu một dự án chỉ đổi đèn sang màu ấm nhưng lại tăng độ sáng tổng thể, biến ______ vẫn có thể làm mức tác động tăng.',
    options: null,
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Giới hạn: từ/cụm từ không quá 2 tiếng. Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Suy_luan_Ham_y',
    difficulty: 'M3',
    question_type: 'Dung_Sai_4_y',
    content: 'Xác định Đúng hoặc Sai cho từng suy luận sau dựa trên toàn bài:\na. Một tuyến phố giảm độ rọi nhưng đồng thời đổi sang quang phổ có khả năng gây tác động mạnh hơn thì chưa thể chỉ từ việc giảm lux mà kết luận tác động sinh học chắc chắn giảm.\nb. Nếu một đèn được che chắn tốt thì dù tăng mạnh độ sáng và kéo dài thời gian hoạt động, tổng tác động sinh học vẫn chắc chắn giảm.\nc. Nếu sau cải tạo các chỉ báo sinh học tốt hơn nhưng tai nạn hoặc cảm giác bất an tăng, phương án vẫn chưa thể coi là tối ưu theo tiêu chí của bài.\nd. Một cấu hình đã cho kết quả tốt ở công viên có thể áp dụng nguyên trạng cho nút giao thông miễn là dùng cùng loại bóng đèn.',
    options: [
      { id: 'a', text: 'Một tuyến phố giảm độ rọi nhưng đồng thời đổi sang quang phổ có khả năng gây tác động mạnh hơn thì chưa thể chỉ từ việc giảm lux mà kết luận tác động sinh học chắc chắn giảm.' },
      { id: 'b', text: 'Nếu một đèn được che chắn tốt thì dù tăng mạnh độ sáng và kéo dài thời gian hoạt động, tổng tác động sinh học vẫn chắc chắn giảm.' },
      { id: 'c', text: 'Nếu sau cải tạo các chỉ báo sinh học tốt hơn nhưng tai nạn hoặc cảm giác bất an tăng, phương án vẫn chưa thể coi là tối ưu theo tiêu chí của bài.' },
      { id: 'd', text: 'Một cấu hình đã cho kết quả tốt ở công viên có thể áp dụng nguyên trạng cho nút giao thông miễn là dùng cùng loại bóng đèn.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (4 ý Đúng/Sai). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Danh_gia_Lap_luan',
    difficulty: 'M3',
    question_type: 'Chon_nhieu_dap_an',
    content: 'Một công viên dự kiến thay đèn hiện tại bằng đèn có ánh sáng ấm hơn, nhưng đồng thời tăng độ rọi và giữ đèn sáng suốt đêm. Chọn các nhận định phù hợp nhất với lập luận của bài đọc.',
    options: [
      { id: 'A', text: 'Chưa thể kết luận tác động sinh học sẽ giảm chỉ vì quang phổ chuyển theo hướng “ấm” hơn.' },
      { id: 'B', text: 'Việc tăng cường độ và kéo dài thời gian hoạt động có thể làm giảm hoặc triệt tiêu lợi ích của thay đổi quang phổ.' },
      { id: 'C', text: 'Vì đây là công viên nên có thể bỏ qua nhu cầu sử dụng của con người khi đánh giá phương án.' },
      { id: 'D', text: 'Nên thu thập dữ liệu trước và sau thay đổi, gồm cả chỉ báo môi trường và các chỉ báo liên quan tới chức năng sử dụng.' },
      { id: 'E', text: 'Nếu số côn trùng quanh một cột đèn giảm sau một đêm thì có thể kết luận toàn bộ hệ sinh thái công viên đã được cải thiện.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Quy tắc All-or-Nothing (chọn nhiều đáp án). Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
  {
    passage_id: 'DH_02',
    passage_text: PASSAGE_2,
    topic: 'Danh_gia_Lap_luan',
    difficulty: 'M3',
    question_type: 'Trac_nghiem_1_dap_an',
    content: 'Sau cải tạo, một khu vực dùng đèn ấm hơn, giảm 20% độ rọi và che chắn tốt hơn, nhưng thời gian bật đèn kéo dài thêm 4 giờ mỗi đêm. Kết luận nào chặt chẽ nhất theo toàn bài?',
    options: [
      { id: 'A', text: 'Tác động sinh học chắc chắn giảm vì ba thay đổi đầu đều theo hướng hạn chế ánh sáng.' },
      { id: 'B', text: 'Tác động sinh học chắc chắn tăng vì thời gian chiếu sáng dài hơn.' },
      { id: 'C', text: 'Chưa thể khẳng định tổng tác động tăng hay giảm; cần xét mức thay đổi của các biến và dữ liệu sau khi triển khai.' },
      { id: 'D', text: 'Chỉ cần so sánh độ rọi trước và sau là đủ để xác định phương án nào tốt hơn.' },
    ],
    answer: 'CHUA_CO_DAP_AN',
    format_note: 'Nguồn gốc chưa kèm đáp án.',
    solution: '',
  },
];

const added = dhItems.map((item) => ({
  id: allocId(),
  section: 'DOC_HIEU',
  ...item,
  source_pdf: 'Đề Đọc hiểu - Thi thử TSA lần 4.pdf',
}));

fs.writeFileSync(path.join(BANK_DIR, 'doc_hieu.json'), JSON.stringify([...docHieu, ...added], null, 2), 'utf8');

const srcPdf = path.join(ROOT, 'pdf_inbox', 'tsa', 'Đề Đọc hiểu - Thi thử TSA lần 4.pdf');
const dstPdf = path.join(ROOT, 'processed_pdfs', 'Đề Đọc hiểu - Thi thử TSA lần 4.pdf');
if (fs.existsSync(srcPdf)) {
  fs.renameSync(srcPdf, dstPdf);
}
console.log('Added', added.length, 'DOC_HIEU questions. Total doc_hieu.json:', docHieu.length + added.length);
