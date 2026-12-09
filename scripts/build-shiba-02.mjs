import { renderAllShiba02Figures } from './render-shiba-02-figures.mjs';
import { processAndSaveTsaExam } from './pdf-to-tsa.mjs';

const imgs = await renderAllShiba02Figures();

const examJson = {
  exam_id: 'TSA_2027_SHIBA_02',
  title: 'Thi thử TSA 2027 Đợt 1 - SHIBA 02',
  total_duration_minutes: 150,
  sections: [
    {
      section_id: 'MATH_THINKING',
      section_name: 'Phần 1: Tư duy Toán học',
      duration_minutes: 60,
      passages: [],
      questions: [
        {
          question_id: 'M01',
          passage_id: null,
          question_type: 'single_choice',
          content: 'Số tự nhiên $m$ nào dưới đây thỏa $m! \\cdot 2027!$ là giai thừa của một số tự nhiên.',
          options: [
            { id: 'A', text: '$m = 2026!$' },
            { id: 'B', text: '$m = 2027! + 1$' },
            { id: 'C', text: '$m = 2027! - 1$' },
            { id: 'D', text: '$m = 2027!$' },
          ],
          correct_answer: 'C',
          explanation: 'Với $m = 2027! - 1$, ta có $m! \\cdot 2027! = (2027! - 1)! \\cdot 2027! = (2027!)!$.',
        },
        {
          question_id: 'M02',
          passage_id: null,
          question_type: 'true_false',
          content: 'Xét tính đúng sai cho các phát biểu sau:',
          sub_items: [
            {
              id: 'a',
              text: 'Nếu ba điểm phân biệt có cùng hoành độ (khác $0$) thì mặt phẳng chứa ba điểm đó song song với mặt phẳng $(Oyz)$.',
              correct_answer: false,
            },
            {
              id: 'b',
              text: 'Tập hợp các điểm thoả mãn tung độ, hoành độ và cao độ của điểm đó bằng nhau là một đường thẳng.',
              correct_answer: true,
            },
            {
              id: 'c',
              text: 'Mỗi đường thẳng có duy nhất một phương trình chính tắc.',
              correct_answer: false,
            },
            {
              id: 'd',
              text: 'Trong một tam giác, hoành độ, tung độ và cao độ của trọng tâm lần lượt bằng trung bình cộng các hoành độ, tung độ và cao độ của ba đỉnh trong tam giác đó.',
              correct_answer: true,
            },
          ],
          explanation: 'a) Sai nếu ba điểm thẳng hàng thì có vô số mặt phẳng chứa chúng. b) Đúng ($x=y=z$). c) Sai vì có vô số điểm đi qua và vectơ chỉ phương. d) Đúng.',
        },
        {
          question_id: 'M03',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Thống kê khối lượng hoa quả bán được mỗi ngày (đơn vị: kg) trong vòng một tháng của một người bán hàng rong được bảng số liệu sau:\n\n<table><tr><th>Khối lượng</th><td>$[4; 5)$</td><td>$[5; 6)$</td><td>$[6; 7)$</td><td>$[7; 8)$</td><td>$[8; 9)$</td><td>$[9; 10]$</td></tr><tr><th>Số ngày</th><td>$3$</td><td>$5$</td><td>$12$</td><td>$5$</td><td>$4$</td><td>$1$</td></tr></table>\n\nGọi $M_0$ (kg) là giá trị ước lượng cho khối lượng hoa quả được bán trong nhiều ngày nhất. Tính $M_0$',
          options: [
            { id: 'A', text: '$6,2$.' },
            { id: 'B', text: '$6,5$.' },
            { id: 'C', text: '$7$.' },
            { id: 'D', text: '$6$.' },
          ],
          correct_answer: 'B',
          explanation: 'Nhóm chứa mốt là $[6; 7)$ nên $M_0 = 6 + \\frac{12-5}{(12-5)+(12-5)}\\cdot 1 = 6,5$.',
        },
        {
          question_id: 'M04',
          passage_id: null,
          question_type: 'single_choice',
          content: 'Tập nghiệm của phương trình $\\cot\\left(x - \\frac{\\pi}{4}\\right) = 0$ là',
          options: [
            { id: 'A', text: '$x = -\\frac{\\pi}{4} + k\\pi$ với $k \\in \\mathbb{Z}$.' },
            { id: 'B', text: '$x = \\frac{\\pi}{2} + k\\pi$ với $k \\in \\mathbb{Z}$.' },
            { id: 'C', text: '$x = \\frac{3\\pi}{4} + k2\\pi$ với $k \\in \\mathbb{Z}$.' },
            { id: 'D', text: '$x = \\frac{\\pi}{4} + k\\pi$ với $k \\in \\mathbb{Z}$.' },
          ],
          correct_answer: 'A',
          explanation: '$\\cot(x - \\frac{\\pi}{4}) = 0 \\Leftrightarrow x - \\frac{\\pi}{4} = \\frac{\\pi}{2} + k\\pi \\Leftrightarrow x = \\frac{3\\pi}{4} + k\\pi = -\\frac{\\pi}{4} + k\\pi$.',
        },
        {
          question_id: 'M05',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Giả sử một vật dao động điều hòa xung quanh vị trí cân bằng theo phương trình $x = 2\\cos\\left(5t - \\frac{\\pi}{6}\\right)$ trong đó thời gian $t$ tính bằng giây và quãng đường $x$ tính bằng centimét. Trong $10$ giây chuyển động đầu tiên, vật đi qua vị trí cân bằng đúng _____ lần.',
          input_type: 'number',
          correct_answer: '16',
          accepted_answers: ['16'],
          explanation: '$x = 0 \\Leftrightarrow t = \\frac{2\\pi}{15} + \\frac{k\\pi}{5} \\in [0; 10] \\Rightarrow k \\in \\{0, 1, \\dots, 15\\}$, có $16$ lần.',
        },
        {
          question_id: 'M06',
          passage_id: null,
          question_type: 'true_false',
          content:
            "Sau khi phát hiện một bệnh dịch, các chuyên gia y tế ước tính số người nhiễm bệnh kể từ ngày xuất hiện bệnh nhân đầu tiên đến ngày thứ $t$ là $f(t) = 30t^2 - t^3$, với $t$ là khoảng thời gian tính theo ngày, $t = 0$ là thời điểm xuất hiện bệnh nhân đầu tiên. Biết rằng $f'(t)$ là tốc độ truyền bệnh (người/ngày) tại thời điểm $t$. Khi đó:",
          sub_items: [
            { id: 'a', text: 'Tốc độ truyền bệnh tại thời điểm ngày thứ $4$ là $272$ (người/ngày).', correct_answer: false },
            { id: 'b', text: 'Tốc độ truyền bệnh đạt giá trị lớn nhất tại thời điểm ngày thứ $10$.', correct_answer: true },
          ],
          explanation: "$f'(t) = 60t - 3t^2$. Tại $t=4$: $f'(4) = 192$. $f''(t) = 60 - 6t = 0 \\Leftrightarrow t = 10$.",
        },
        {
          question_id: 'M07',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Theo thiết kế nguyên bản, tháp Eiffel ở Pháp có chiều cao $300$ mét và cân nặng khoảng $10000$ tấn. Một bảo tàng muốn xây dựng mô hình thu nhỏ của tháp với cùng chất liệu, đồng dạng với tháp Eiffel nguyên bản, có cân nặng $10$ kilôgam. Biết rằng khối lượng tỉ lệ thuận với thể tích, đồng thời tỉ lệ thể tích giữa mô hình và tháp Eiffel bằng lập phương tỉ lệ các kích thước của chúng. Chiều cao mô hình tháp là',
          options: [
            { id: 'A', text: '$3$ mét.' },
            { id: 'B', text: '$30$ mét.' },
            { id: 'C', text: '$0,3$ milimét.' },
            { id: 'D', text: '$30$ centimét.' },
          ],
          correct_answer: 'A',
          explanation: 'Tỉ lệ khối lượng là $\\frac{10}{10^7} = 10^{-6} \\Rightarrow$ tỉ lệ kích thước là $10^{-2} \\Rightarrow h = 300 \\cdot 10^{-2} = 3$ m.',
        },
        {
          question_id: 'M08',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Gọi $S$ là tập hợp các giá trị của tham số $m$ để hàm số $y = \\frac{mx + m + 2}{x + m}$ nghịch biến trên khoảng $(-1; +\\infty)$. Tập hợp $S = [$ _____ ; _____ $)$.',
          input_type: 'text',
          correct_answer: '1; 2',
          accepted_answers: ['1; 2', '1;2', '1, 2', '[1; 2)'],
          explanation: "$y' = \\frac{m^2 - m - 2}{(x+m)^2} < 0 \\Leftrightarrow -1 < m < 2$ và $-m \\le -1 \\Leftrightarrow m \\ge 1 \\Rightarrow S = [1; 2)$.",
        },
        {
          question_id: 'M09',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Cho $F(x)$ là một nguyên hàm của hàm số $f(x) = e^{x^2}(x^3 - 4x)$ trên $\\mathbb{R}$. Hàm số $F(x)$ có _____ điểm cực trị.',
          input_type: 'number',
          correct_answer: '3',
          accepted_answers: ['3'],
          explanation: "$F'(x) = f(x) = x(x^2-4)e^{x^2}$ đổi dấu tại $x = -2, 0, 2$ nên có $3$ điểm cực trị.",
        },
        {
          question_id: 'M10',
          passage_id: null,
          question_type: 'true_false',
          content: 'Cho tập hợp $A = \\{1; 2; 3; 4; 5; 6\\}$. Khi đó',
          sub_items: [
            { id: 'a', text: 'Tập hợp $A$ có $64$ tập con khác rỗng.', correct_answer: false },
            { id: 'b', text: 'Tập hợp $A$ có $20$ tập con có $3$ phần tử.', correct_answer: true },
            { id: 'c', text: 'Số tập con có $2$ phần tử của $A$ bằng số tập con có $4$ phần tử của $A$.', correct_answer: true },
          ],
          explanation: 'Số tập con khác rỗng là $2^6 - 1 = 63$. $C_6^3 = 20$. $C_6^2 = C_6^4 = 15$.',
        },
        {
          question_id: 'M11',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Dãy số $(u_n)$ cho bởi hệ thức truy hồi $\\begin{cases} u_1 = 1 \\\\ u_n = n \\cdot u_{n-1}, n \\ge 2 \\end{cases}$. Kéo ô thích hợp thả vào vị trí tương ứng để hoàn thành các câu sau:\n- $u_6 =$ [blank_1].\n- $u_n =$ [blank_2].',
          drag_pool: ['120', '5040', '720', '$n$', '$n!$', '$n^n$', '$n^2$'],
          correct_answer: { blank_1: '720', blank_2: '$n!$' },
          explanation: '$u_n = n!$, do đó $u_6 = 6! = 720$.',
        },
        {
          question_id: 'M12',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Cho hàm số $y = f(x)$ có bảng biến thiên như sau. Kéo ô thích hợp thả vào các vị trí để có mệnh đề đúng:\n- Hàm số đã cho có [blank_1] điểm cực trị.\n- Đồ thị hàm số đã cho có điểm cực đại với tung độ bằng [blank_2].\n- Đồ thị hàm số đã cho có tất cả [blank_3] đường tiệm cận đứng và ngang.',
          images: [imgs.math_q12],
          drag_pool: ['1', '0', '3', '2'],
          correct_answer: { blank_1: '1', blank_2: '3', blank_3: '2' },
          explanation: 'Hàm số đạt cực đại tại $x=0, y_{CĐ}=3$ (1 cực trị). Có 2 tiệm cận ngang $y=0, y=10$, không có TCĐ.',
        },
        {
          question_id: 'M13',
          passage_id: null,
          question_type: 'true_false',
          content:
            'Cho một cái hộp có nắp, có dạng khối trụ với bán kính đáy là $10$ cm và khoảng cách giữa hai đáy trụ là $56$ cm. Thả các quả bóng có dạng khối cầu vào trong hộp sao cho các quả bóng tiếp xúc ngoài với nhau và tiếp xúc với thành hộp theo một đường tròn. Gọi $(P)$ là mặt phẳng song song với trục của khối trụ và cắt khối trụ theo thiết diện là tứ giác $ABCD$. Khi đó:',
          sub_items: [
            { id: 'a', text: 'Thể tích của hộp là $5600\\pi\\text{ cm}^3$.', correct_answer: true },
            { id: 'b', text: 'Hộp có thể đựng được $3$ quả bóng.', correct_answer: false },
            { id: 'c', text: 'Biết diện tích thiết diện $ABCD$ bằng $80\\text{ cm}^2$, khi đó khoảng cách từ trục khối trụ đến mặt phẳng $(P)$ lớn hơn $9$ cm.', correct_answer: true },
          ],
          explanation: '$V = \\pi \\cdot 10^2 \\cdot 56 = 5600\\pi$. Mỗi quả bóng có đường kính $20$ cm nên 3 quả cao $60 > 56$ cm (không đựng được). Thiết diện $AB = \\frac{80}{56} = \\frac{10}{7} \\Rightarrow d = \\sqrt{10^2 - (5/7)^2} > 9$.',
        },
        {
          question_id: 'M14',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Điểm tổng kết cuối năm học lớp 10 của Nam và Sơn được cho trong bảng sau:\n\n<table><tr><th></th><th>Ngữ văn</th><th>Lịch sử</th><th>Địa</th><th>Toán</th><th>Lý</th><th>Hóa</th><th>Anh</th><th>Sinh</th><th>GDCD</th><th>Thể dục</th><th>Công nghệ</th></tr><tr><th>Nam</th><td>$7$</td><td>$7,5$</td><td>$7,8$</td><td>$8$</td><td>$7$</td><td>$7,2$</td><td>$7,5$</td><td>$8$</td><td>$8$</td><td>$7,5$</td><td>$7$</td></tr><tr><th>Sơn</th><td>$6$</td><td>$5,5$</td><td>$5,5$</td><td>$8$</td><td>$8$</td><td>$9$</td><td>$9$</td><td>$7,5$</td><td>$8,5$</td><td>$8$</td><td>$7,5$</td></tr></table>\n\nXét các khẳng định:\n(1) Điểm trung bình các môn học cuối năm lớp 10 của Nam lớn hơn điểm trung bình các môn học cuối năm lớp 10 của Sơn.\n(2) Số trung vị của điểm các môn học cuối năm lớp 10 của Nam là $7,5$. Số trung vị của điểm các môn học cuối năm lớp 10 của Sơn là $8$.\n(3) Mốt của điểm các môn học cuối năm lớp 10 của Nam nhỏ hơn hoặc bằng mốt của điểm các môn học cuối năm lớp 10 của Sơn.\n(4) Phương sai của điểm các môn học cuối năm lớp 10 của Sơn lớn hơn chín lần phương sai của điểm các môn học cuối năm lớp 10 của Nam.\nTrong các khẳng định trên, số khẳng định sai là',
          options: [
            { id: 'A', text: '$1$.' },
            { id: 'B', text: '$2$.' },
            { id: 'C', text: '$3$.' },
            { id: 'D', text: '$4$.' },
          ],
          correct_answer: 'B',
          explanation: 'Điểm TB của Nam và Sơn đều là $7,5$ nên (1) sai. (2) và (3) đúng. $s_{\\text{Sơn}}^2 \\approx 1,45 < 9 \\cdot 0,164 = 1,47$ nên (4) sai. Có 2 khẳng định sai.',
        },
        {
          question_id: 'M15',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Điền số nguyên thích hợp vào chỗ trống: Cho hàm số $y = \\frac{2x + 1}{x + 1}$ có đồ thị $(C)$. Có tất cả _____ tiếp tuyến của đồ thị $(C)$ song song với đường thẳng $\\Delta: y = x + 1$.',
          input_type: 'number',
          correct_answer: '1',
          accepted_answers: ['1'],
          explanation: "$y' = \\frac{1}{(x+1)^2} = 1 \\Leftrightarrow x = 0$ (tiếp tuyến trùng $\\Delta$) hoặc $x = -2$ (tiếp tuyến $y = x + 5 \\parallel \\Delta$). Vậy có $1$ tiếp tuyến.",
        },
        {
          question_id: 'M16',
          passage_id: null,
          question_type: 'true_false',
          content:
            'Một vật chuyển động với li độ $x$ phụ thuộc thời gian $t$ được tính theo phương trình $x = 3\\cos\\left(2\\pi t + \\frac{\\pi}{4}\\right)$. Khi đó:',
          sub_items: [
            { id: 'a', text: 'Vận tốc tức thời của vật tại thời điểm $t$ là $v = -6\\sin\\left(2\\pi t + \\frac{\\pi}{4}\\right)$.', correct_answer: false },
            { id: 'b', text: 'Gia tốc tức thời của vật tại thời điểm $t$ là $a = -12\\pi^2\\sin\\left(2\\pi t + \\frac{\\pi}{4}\\right)$.', correct_answer: false },
            { id: 'c', text: 'Khi vật ở vị trí cân bằng ($x = 0$) thì gia tốc tức thời của vật bằng $0$.', correct_answer: true },
          ],
          explanation: "$v = -6\\pi\\sin(2\\pi t + \\frac{\\pi}{4})$, $a = -12\\pi^2\\cos(2\\pi t + \\frac{\\pi}{4}) = -4\\pi^2 x$, nên khi $x=0$ thì $a=0$.",
        },
        {
          question_id: 'M17',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Cho phương trình $\\log_2^2 x - 4\\log_2 x + m - 3 = 0$. Có tất cả bao nhiêu giá trị nguyên của tham số $m$ để phương trình đã cho có hai nghiệm phân biệt thỏa mãn $x_1 > x_2 > 1$?',
          options: [
            { id: 'A', text: '$3$.' },
            { id: 'B', text: '$4$.' },
            { id: 'C', text: '$6$.' },
            { id: 'D', text: '$5$.' },
          ],
          correct_answer: 'A',
          explanation: 'Đặt $t = \\log_2 x > 0$: $t^2 - 4t + m - 3 = 0$ có 2 nghiệm dương phân biệt $\\Leftrightarrow 3 < m < 7 \\Rightarrow m \\in \\{4, 5, 6\\}$.',
        },
        {
          question_id: 'M18',
          passage_id: null,
          question_type: 'single_choice',
          content:
            "Trong không gian với hệ tọa độ $Oxyz$, cho hình lăng trụ $ABC.A'B'C'$ có tọa độ các đỉnh $A(0; 0; 0)$, $B(0; a; 0)$, $C\\left(\\frac{a\\sqrt{3}}{2}; \\frac{a}{2}; 0\\right)$ và $A'(0; 0; 2a)$. Gọi $D$ là trung điểm cạnh $BB'$ và $M$ di động trên cạnh $AA'$. Diện tích tam giác $MDC'$ đạt giá trị nhỏ nhất là",
          options: [
            { id: 'A', text: '$\\frac{a^2\\sqrt{3}}{4}$.' },
            { id: 'B', text: '$\\frac{a^2\\sqrt{5}}{4}$.' },
            { id: 'C', text: '$\\frac{a^2\\sqrt{6}}{4}$.' },
            { id: 'D', text: '$\\frac{a^2\\sqrt{15}}{4}$.' },
          ],
          correct_answer: 'C',
          explanation: "Tính khoảng cách từ $M(0;0;z)$ đến $DC'$ đạt GTNN bằng $\\frac{a\\sqrt{3}}{2}$, với $DC' = a\\sqrt{2} \\Rightarrow S_{\\min} = \\frac{a^2\\sqrt{6}}{4}$.",
        },
        {
          question_id: 'M19',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Điền số thích hợp vào chỗ trống:\nTrong mặt phẳng $Oxy$, lấy $2$ điểm phân biệt trong góc phần tư thứ nhất, $3$ điểm phân biệt trong góc phần tư thứ hai, $4$ điểm phân biệt trong góc phần tư thứ ba và $5$ điểm phân biệt trong góc phần tư thứ tư (các điểm không nằm trên các trục tọa độ). Chọn hai điểm bất kì trong các điểm vừa lấy. Xác suất để đoạn thẳng nối hai điểm đó cắt cả hai trục tọa độ là $\\frac{a}{b}$ (phân số tối giản). Giá trị của $3a + 6b$ là _____ .',
          input_type: 'number',
          correct_answer: '615',
          accepted_answers: ['615'],
          explanation: 'Số cách chọn cắt cả 2 trục: $2\\cdot 4 + 3\\cdot 5 = 23$. Tổng $C_{14}^2 = 91 \\Rightarrow \\frac{a}{b} = \\frac{23}{91} \\Rightarrow 3a + 6b = 69 + 546 = 615$.',
        },
        {
          question_id: 'M20',
          passage_id: null,
          question_type: 'single_choice',
          content: 'Giới hạn $\\lim_{x \\to -\\infty} \\sqrt{\\frac{2x - 7}{x}}$ bằng',
          options: [
            { id: 'A', text: '$2$.' },
            { id: 'B', text: '$\\sqrt{2}$.' },
            { id: 'C', text: '$-\\sqrt{2}$.' },
            { id: 'D', text: 'Không tồn tại.' },
          ],
          correct_answer: 'B',
          explanation: '$\\lim_{x\\to -\\infty} \\sqrt{2 - \\frac{7}{x}} = \\sqrt{2}$.',
        },
        {
          question_id: 'M21',
          passage_id: null,
          question_type: 'true_false',
          content:
            'Số nguyên tố Mersenne là một số nguyên tố có dạng $2^n - 1$, với $n \\in \\mathbb{N}$. Ví dụ $31 = 2^5 - 1$ là một số nguyên tố Mersenne. Khi đó',
          sub_items: [
            { id: 'a', text: 'Nếu $2^n - 1$ là số nguyên tố Mersenne thì $n$ là số nguyên tố.', correct_answer: true },
            { id: 'b', text: 'Nếu $n$ là số nguyên tố thì $2^n - 1$ là số nguyên tố Mersenne.', correct_answer: false },
            { id: 'c', text: 'Nếu $n$ không là số nguyên tố thì $2^n - 1$ không là số nguyên tố Mersenne.', correct_answer: true },
          ],
          explanation: 'b) Sai vì $n = 11$ nguyên tố nhưng $2^{11}-1 = 2047 = 23 \\cdot 89$ là hợp số.',
        },
        {
          question_id: 'M22',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Trong không gian $Oxyz$, cho ba điểm $A(1; 0; 0)$, $B(2; 0; 1)$, $C(1; 1; 1)$ và mặt phẳng $(P): x + y + z - 6 = 0$. Gọi $(S)$ là mặt cầu đi qua ba điểm $A, B, C$ và có tâm thuộc mặt phẳng $(P)$. Kéo số ở các ô vuông thả vào vị trí thích hợp trong các câu sau:\n- Bán kính mặt cầu $(S)$ bằng [blank_1].\n- Tâm mặt cầu $(S)$ có tung độ bằng [blank_2]; cao độ bằng [blank_3].',
          drag_pool: ['4', '-3', '$\\sqrt{41}$'],
          correct_answer: { blank_1: '$\\sqrt{41}$', blank_2: '4', blank_3: '-3' },
          explanation: 'Giải hệ $IA=IB=IC$ và $I \\in (P)$ được $I(5; 4; -3)$, $R = IA = \\sqrt{41}$.',
        },
        {
          question_id: 'M23',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Một bể chứa $1$ mét khối nước muối có nồng độ là $0,1$ (gam/lít). Người ta bơm nước muối có nồng độ $0,2$ (gam/lít) vào bể với tốc độ bơm là $20$ (lít/phút). Gọi $f(t)$ là nồng độ muối (gam/lít) trong bể sau thời gian $t$ phút tính từ lúc bắt đầu bơm. Kéo ô thích hợp vào vị trí tương ứng trong các câu sau:\n- Nồng độ muối của nước trong bể sau $t$ phút kể từ lúc bắt đầu bơm là [blank_1] gam/lít.\n- Khi thời gian $t$ đủ lớn, nồng độ muối trong bể tiệm cận đến [blank_2] gam/lít.',
          drag_pool: ['0,1', '$\\frac{t + 100}{5t + 250}$', '0,2', '$\\frac{t + 25}{5t + 250}$', '100', '20'],
          correct_answer: { blank_1: '$\\frac{t + 25}{5t + 250}$', blank_2: '0,2' },
          explanation: '$f(t) = \\frac{100 + 4t}{1000 + 20t} = \\frac{t + 25}{5t + 250} \\to 0,2$ khi $t \\to +\\infty$.',
        },
        {
          question_id: 'M24',
          passage_id: null,
          question_type: 'true_false',
          content:
            'Cho khối chóp $S.ABC$ có đáy là tam giác đều, $SA \\perp (ABC)$, $SC = a\\sqrt{3}$ và $SC$ hợp với đáy một góc $30^\\circ$. Khi đó',
          sub_items: [
            { id: 'a', text: 'Chiều cao của khối chóp bằng $\\frac{a\\sqrt{3}}{2}$.', correct_answer: true },
            { id: 'b', text: 'Độ dài các cạnh của tam giác $ABC$ bằng $\\frac{a}{3}$.', correct_answer: false },
            { id: 'c', text: 'Thể tích của khối chóp là $\\frac{9a^3}{32}$.', correct_answer: true },
          ],
          explanation: '$SA = SC\\sin 30^\\circ = \\frac{a\\sqrt{3}}{2}$; $AC = \\frac{3a}{2}$; $V = \\frac{1}{3}\\cdot\\frac{(3a/2)^2\\sqrt{3}}{4}\\cdot\\frac{a\\sqrt{3}}{2} = \\frac{9a^3}{32}$.',
        },
        {
          question_id: 'M25',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Điền các số nguyên thích hợp vào chỗ trống:\nBiết rằng giới hạn $\\lim_{x \\to \\sqrt{5}} \\frac{4x^2 - 20}{x - \\sqrt{5}} = a\\sqrt{b}$, $a, b \\in \\mathbb{N}^*$ và $a$ là số nguyên tố.\n- Giá trị của $a$ bằng _____ .\n- Giá trị của $b$ bằng _____ .',
          input_type: 'text',
          correct_answer: '2; 80',
          accepted_answers: ['2; 80', '2, 80', '2;80'],
          explanation: 'Giới hạn bằng $8\\sqrt{5} = 2\\sqrt{80}$ với $a=2$ là số nguyên tố, $b=80$.',
        },
        {
          question_id: 'M26',
          passage_id: null,
          question_type: 'true_false',
          content:
            'Cho hàm số $f(x) = \\sqrt{ax^2 + 12} + bx - 3$, với $a, b \\in \\mathbb{R}$. Biết rằng tồn tại $a, b$ để giới hạn $\\lim_{x \\to 1} \\frac{f(x)}{x^3 - 3x + 2}$ hữu hạn. Khi đó',
          sub_items: [
            { id: 'a', text: 'Giá trị của $f(1) = 0$.', correct_answer: true },
            { id: 'b', text: 'Giá trị của $a = -1$.', correct_answer: false },
            { id: 'c', text: 'Giá trị của $\\lim_{x \\to 1} \\frac{f(x)}{x^3 - 3x + 2} = \\frac{1}{8}$.', correct_answer: true },
          ],
          explanation: 'Vì mẫu có nghiệm kép $x=1$ nên $f(1) = f\'(1) = 0 \\Rightarrow a = 4, b = -1$. Giới hạn bằng $\\frac{f\'\'(1)}{6} = \\frac{1}{8}$.',
        },
        {
          question_id: 'M27',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Tìm tập hợp tất cả các giá trị thực của tham số $m$ để hàm số $y = mx - (m + 1)\\cos x$ đồng biến trên $\\mathbb{R}$.',
          options: [
            { id: 'A', text: '$\\varnothing$.' },
            { id: 'B', text: '$\\left[-1; -\\frac{1}{2}\\right]$.' },
            { id: 'C', text: '$\\left(-\\infty; -\\frac{1}{2}\\right)$.' },
            { id: 'D', text: '$(-1; +\\infty)$.' },
          ],
          correct_answer: 'A',
          explanation: "$y' = m + (m+1)\\sin x \\ge 0\\ \\forall x$. Khi $\\sin x = -1$ thì $y' = -1 < 0$ với mọi $m$, nên tập hợp là $\\varnothing$.",
        },
        {
          question_id: 'M28',
          passage_id: null,
          question_type: 'true_false',
          content: 'Cho $a, b$ là các số dương thỏa mãn $\\log_9 a = \\log_{16} b = \\log_{10} \\frac{4b - a}{2}$. Khi đó',
          sub_items: [
            { id: 'a', text: 'Đặt $\\log_9 a = \\log_{16} b = \\log_{10} \\frac{4b - a}{2} = t$. Khi đó $4 \\cdot 16^t - 9^t + 2 \\cdot 10^t = 0$.', correct_answer: false },
            { id: 'b', text: 'Đặt $\\log_9 a = \\log_{16} b = \\log_{10} \\frac{4b - a}{2} = t$. Khi đó $t < 0$.', correct_answer: true },
            { id: 'c', text: 'Tỉ số $\\frac{a}{b} = \\frac{3 + \\sqrt{5}}{8}$.', correct_answer: false },
          ],
          explanation: 'Ta có $4 \\cdot 16^t - 9^t - 2 \\cdot 10^t = 0$, nghiệm $t \\in (-1; 0)$ nên $t < 0$.',
        },
        {
          question_id: 'M29',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Một hộp chứa $11$ quả cầu được đánh số theo thứ tự từ $1$ đến $11$, lấy ngẫu nhiên $6$ quả cầu. Tính xác suất để tổng của các số được ghi trên $6$ quả cầu đó là số lẻ.',
          options: [
            { id: 'A', text: '$\\frac{118}{231}$.' },
            { id: 'B', text: '$\\frac{113}{231}$.' },
            { id: 'C', text: '$\\frac{114}{231}$.' },
            { id: 'D', text: '$\\frac{115}{231}$.' },
          ],
          correct_answer: 'A',
          explanation: 'Có $6$ số lẻ, $5$ số chẵn. Tổng lẻ khi số quả lẻ là $1, 3$ hoặc $5$: $\\frac{C_6^1 C_5^5 + C_6^3 C_5^3 + C_6^5 C_5^1}{C_{11}^6} = \\frac{236}{462} = \\frac{118}{231}$.',
        },
        {
          question_id: 'M30',
          passage_id: null,
          question_type: 'true_false',
          content: 'Cho hàm số $F(x) = xe^{2x}$ là nguyên hàm của hàm số $f(x)$ trên $\\mathbb{R}$. Khi đó',
          sub_items: [
            { id: 'a', text: '$\\int f(x)dx = xe^{2x} + C$, với $C$ là hằng số.', correct_answer: true },
            { id: 'b', text: '$\\int xe^{2x}dx = f(x) + C$.', correct_answer: false },
            { id: 'c', text: '$f(1) = 2e^2$.', correct_answer: false },
            { id: 'd', text: 'Hàm số $y = \\int xe^{2x}dx$ có đúng một điểm cực trị.', correct_answer: true },
          ],
          explanation: "$f(x) = F'(x) = (2x+1)e^{2x} \\Rightarrow f(1) = 3e^2$. $y' = xe^{2x} = 0 \\Leftrightarrow x = 0$ nên có 1 cực trị.",
        },
        {
          question_id: 'M31',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            "Cho hình lăng trụ đứng $ABC.A'B'C'$ có đáy $ABC$ là tam giác vuông cân tại $A$. Biết $AB = 1$, góc giữa $A'C$ và $(ABC)$ bằng $60^\\circ$. Kéo các ô sau đây thả vào vị trí thích hợp để được phát biểu đúng:\n- Thể tích khối lăng trụ đã cho bằng [blank_1].\n- Diện tích mặt cầu ngoại tiếp khối chóp $C'.ABB'A'$ là [blank_2].",
          drag_pool: ['$\\frac{\\sqrt{5}}{2}$', '$5\\pi$', '$\\frac{\\sqrt{3}}{2}$', '$\\frac{\\sqrt{5}}{\\pi}$'],
          correct_answer: { blank_1: '$\\frac{\\sqrt{3}}{2}$', blank_2: '$5\\pi$' },
          explanation: "$AA' = \\sqrt{3} \\Rightarrow V = \\frac{1}{2}\\cdot 1\\cdot 1\\cdot \\sqrt{3} = \\frac{\\sqrt{3}}{2}$; $R^2 = \\frac{5}{4} \\Rightarrow S = 4\\pi R^2 = 5\\pi$.",
        },
        {
          question_id: 'M32',
          passage_id: null,
          question_type: 'single_choice',
          content: 'Cho các dãy số $(u_n)$ và $(v_n)$ có giới hạn hữu hạn. Mệnh đề nào dưới đây là đúng:',
          options: [
            { id: 'A', text: '$\\lim(u_n \\pm v_n) = \\lim u_n \\pm \\lim v_n$.' },
            { id: 'B', text: '$\\lim \\sqrt{u_n}$ hữu hạn khi $\\lim u_n \\ge 0$.' },
            { id: 'C', text: '$\\lim\\left(\\frac{u_n}{v_n}\\right)$ hữu hạn khi $\\lim v_n \\ne 0$.' },
            { id: 'D', text: 'Nếu $u_n < v_n, \\forall n \\in \\mathbb{N}^*$ thì $\\lim u_n < \\lim v_n$.' },
          ],
          correct_answer: 'A',
          explanation: 'Theo định lý giới hạn hữu hạn của dãy số, $\\lim(u_n \\pm v_n) = \\lim u_n \\pm \\lim v_n$.',
        },
        {
          question_id: 'M33',
          passage_id: null,
          question_type: 'true_false',
          content: 'Cho hàm số $y = \\frac{1 + \\sin x}{\\cos^2 x + \\sin x + 1}$. Khi đó',
          sub_items: [
            { id: 'a', text: 'Giá trị nhỏ nhất của hàm số là $m = \\frac{1}{3}$.', correct_answer: false },
            { id: 'b', text: 'Khi $x = \\frac{\\pi}{2} + k4\\pi, k \\in \\mathbb{Z}$, hàm số đạt giá trị lớn nhất.', correct_answer: true },
            { id: 'c', text: 'Gọi $A, B$ là hai điểm phân biệt trên đồ thị hàm số sao cho tung độ $A, B$ có giá trị nguyên. Khi đó đường thẳng $AB$ song song với trục hoành.', correct_answer: true },
          ],
          explanation: '$y = \\frac{1}{2 - \\sin x} \\in (\\frac{1}{3}; 1]$ nên không có GTNN. Đạt GTLN $y=1$ khi $\\sin x = 1$. Tung độ nguyên duy nhất là $y = 1$.',
        },
        {
          question_id: 'M34',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Cho một tấm tôn hình vuông có cạnh bằng $a$. Người ta cắt $4$ góc của tấm tôn như hình vẽ để có thể gập được một hình chóp tứ giác đều. Để khối chóp thu được có thể tích lớn nhất thì tổng diện tích các miếng tôn bị cắt bỏ là',
          images: [imgs.math_q34],
          options: [
            { id: 'A', text: '$\\frac{a^3}{3}$.' },
            { id: 'B', text: '$\\frac{3a^2}{5}$.' },
            { id: 'C', text: '$\\frac{a^2}{\\sqrt{5}}$.' },
            { id: 'D', text: '$\\frac{2a^2}{5}$.' },
          ],
          correct_answer: 'B',
          explanation: 'Đặt cạnh đáy là $x$, $V$ đạt cực đại tại $x = \\frac{2a}{5}$. Diện tích phần giữ lại là $ax = \\frac{2a^2}{5}$, nên phần cắt bỏ là $\\frac{3a^2}{5}$.',
        },
        {
          question_id: 'M35',
          passage_id: null,
          question_type: 'single_choice',
          content:
            'Trong không gian $Oxyz$ cho mặt cầu $(S): (x - 1)^2 + y^2 + (z - 2)^2 = 10$ và hai điểm $A(1; 2; -4); B(1; 2; 14)$. Điểm $M(a; b; c)$ là điểm nằm trên mặt cầu $(S)$ sao cho $P = MA + 2MB$ đạt giá trị nhỏ nhất. Khi đó $a + b + c$ bằng',
          options: [
            { id: 'A', text: '$\\frac{7}{41}$.' },
            { id: 'B', text: '$\\frac{23}{41}$.' },
            { id: 'C', text: '$4$.' },
            { id: 'D', text: '$7$.' },
          ],
          correct_answer: 'D',
          explanation: "Lấy $A'(1; \\frac{1}{2}; \\frac{1}{2})$ sao cho $MA = 2MA'$. $M = A'B \\cap (S) \\Rightarrow M(1; 1; 5) \\Rightarrow a+b+c = 7$.",
        },
        {
          question_id: 'M36',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Một trạm phát $2$ loại tín hiệu $A$ và $B$ với xác suất tương ứng $0,84; 0,16$. Do có nhiễu tín hiệu trên đường truyền nên $\\frac{1}{7}$ tín hiệu $A$ bị méo thu thành tín hiệu $B$, còn $\\frac{1}{9}$ tín hiệu $B$ thành tín hiệu $A$. Kéo ô thích hợp thả vào vị trí tương ứng để hoàn thành các câu sau:\n- Xác suất thu được tín hiệu $A$ là [blank_1].\n- Giả sử tín hiệu thu được là $A$, xác suất để thu được đúng tín hiệu $A$ lúc phát là [blank_2].',
          drag_pool: ['$\\frac{59}{225}$', '$\\frac{166}{225}$', '$\\frac{2}{83}$', '$\\frac{81}{83}$'],
          correct_answer: { blank_1: '$\\frac{166}{225}$', blank_2: '$\\frac{81}{83}$' },
          explanation: '$P(A_{\\text{thu}}) = 0,84 \\cdot \\frac{6}{7} + 0,16 \\cdot \\frac{1}{9} = \\frac{166}{225}$. Theo Bayes: $P = \\frac{0,72}{166/225} = \\frac{81}{83}$.',
        },
        {
          question_id: 'M37',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Cho một lưới ô vuông được tạo thành từ các ô vuông đơn vị có diện tích bằng $2$ và một đường thẳng $d$. Thể tích của khối tròn xoay thu được khi quay phần tô đậm quanh $d$ bằng $a\\pi$. Giá trị của $a$ bằng _____ .',
          images: [imgs.math_q37],
          input_type: 'number',
          correct_answer: '24',
          accepted_answers: ['24'],
          explanation: 'Theo định lý Pappus-Guldin, $V = 2\\pi(1\\cdot 2 + 2\\cdot 2 + 3\\cdot 2) = 24\\pi \\Rightarrow a = 24$.',
        },
        {
          question_id: 'M38',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Duy và Tú, mỗi người có một khối lập phương đồng chất, có cùng kích thước và khối lượng, và cả $6$ mặt của hai khối lập phương đều có màu trắng. Hai người được cung cấp hai loại sơn: màu đỏ và màu xanh. Với mỗi mặt của khối lập phương, Duy và Tú sẽ chọn ngẫu nhiên một trong hai màu này để sơn. Biết rằng sau khi sơn, hai khối lập phương được coi là giống nhau hoàn toàn (không thể phân biệt) khi ta có thể thực hiện các phép xoay khối này trong không gian ba chiều sao cho nó trùng khít về mặt màu sắc với khối kia. Tính xác suất để sau khi cả hai người sơn xong, hai khối lập phương thu được là không thể phân biệt được (kết quả làm tròn đến hàng phần trăm).\nĐiền đáp án: _____',
          input_type: 'number',
          correct_answer: '0,14',
          accepted_answers: ['0,14', '0.14'],
          explanation: 'Xác suất bằng $\\frac{588}{4096} \\approx 0,14$.',
        },
        {
          question_id: 'M39',
          passage_id: null,
          question_type: 'drag_and_drop',
          content:
            'Gọi $M$ là giá trị lớn nhất của hàm số $f(x) = \\sin^{2026} x \\cdot \\cos^{2028} x$. Kéo ô thích hợp thả vào vị trí tương ứng để hoàn thành các câu sau:\n- Nếu $f(x_0) = M$ thì giá trị của $\\tan^2 x_0$ là [blank_1].\n- Giá trị của $M$ là [blank_2].',
          drag_pool: [
            '$\\frac{1013}{1014}$',
            '$\\frac{1013^{1013}\\cdot 1014^{1014}}{2027^{2027}}$',
            '$\\frac{1014}{1013}$',
            '$\\frac{1013}{2027}$',
            '$\\frac{1013^{1014}\\cdot 1014^{1013}}{2027^{2027}}$',
            '$\\frac{1013^{1013}\\cdot 1014^{1014}}{2026^{2026}}$',
          ],
          correct_answer: {
            blank_1: '$\\frac{1013}{1014}$',
            blank_2: '$\\frac{1013^{1013}\\cdot 1014^{1014}}{2027^{2027}}$',
          },
          explanation: 'Đặt $t = \\sin^2 x \\in [0; 1]$, đạt max tại $t = \\frac{1013}{2027} \\Rightarrow \\tan^2 x_0 = \\frac{1013}{1014}$.',
        },
        {
          question_id: 'M40',
          passage_id: null,
          question_type: 'short_answer',
          content:
            'Cho hàm số $y = mx^4 - (2m + 1)x^2 + 2$ có đồ thị cắt trục tung tại $A$ và cắt trục hoành tại lần lượt $4$ điểm $B, C, D, E$ như hình vẽ. Cho biết tam giác $ACE$ vuông tại $A$, gọi $M$ là giá trị nhỏ nhất của $y$. Giá trị của $8M$ là: _____ .',
          images: [imgs.math_q40],
          input_type: 'number',
          correct_answer: '-9',
          accepted_answers: ['-9'],
          explanation: '$\\triangle ACE$ vuông tại $A \\Rightarrow OA^2 = OC \\cdot OE \\Rightarrow m = \\frac{1}{8} \\Rightarrow M = -\\frac{9}{8} \\Rightarrow 8M = -9$.',
        },
      ],
    },
    {
      section_id: 'READING_COMP',
      section_name: 'Phần 2: Tư duy Đọc hiểu',
      duration_minutes: 30,
      passages: [
        {
          passage_id: 'P_READ_01',
          title: 'TÔI CÓ MỘT GIẤC MƠ (Câu 1 - 10)',
          content: `**TÔI CÓ MỘT GIẤC MƠ**

(1) Tôi rất vui được tham dự cùng các bạn ngày hôm nay, trong một sự kiện sẽ đi vào lịch sử nước Mỹ như một cuộc biểu dương tuyệt vời nhất dành cho tự do.

(2) Một trăm năm trước đây, một người Mỹ vĩ đại, người mà chúng ta đang đứng dưới bóng của ông ngày hôm nay, đã ký Tuyên ngôn Giải phóng Nô lệ. Sắc lệnh trọng yếu ấy đã trở thành ngọn hải đăng của hy vọng, dẫn đường cho hàng triệu nô lệ da đen, những con người đang héo mòn trong sự bất công. Nó như một ánh rạng đông đầy hạnh phúc, chấm dứt đêm dài nô lệ.

(3) Nhưng một trăm năm sau, những người da đen vẫn chưa được tự do. Một trăm năm sau, cuộc sống của những người da đen, đáng buồn thay, vẫn đang bị làm cho tàn tạ bởi gông xiềng của nạn phân biệt chủng tộc. Một trăm năm sau, những người da đen phải sống trên những hòn đảo nghèo đói giữa một đại dương thịnh vượng về vật chất. Một trăm năm sau, người da đen vẫn ốm mòn trong những ngóc ngách của xã hội Mỹ, và cảm thấy phải lưu vong ngay trên chính mảnh đất của họ. Bởi thế, chúng ta đã tới đây ngày hôm nay, để lên tiếng về tình cảnh đáng xấu hổ đó.
[...]

(4) Sẽ là thảm hoạ nếu nước Mỹ coi nhẹ vấn đề cấp bách này. Mùa hè oi bức của những người dân da đen bất mãn sẽ không qua đi, cho tới khi làn gió thu của tự do và bình đẳng tới. 1963 sẽ không phải là năm kết thúc, mà là năm bắt đầu. Với những ai đang hy vọng viển vông rằng người da đen chỉ đang xả bớt sự bực bội và rồi sẽ trở nên hài lòng, thì xin thưa, nếu nước Mỹ phớt lờ chúng tôi để trở lại với công việc kinh doanh thường nhật, thì người da đen sẽ khiến họ phải giật mình tỉnh giấc. Nước Mỹ sẽ không bình yên cho tới khi người da đen nhận được quyền công dân của mình. Những cơn lốc của các cuộc nổi dậy sẽ làm rung chuyển nền móng của nước Mỹ chừng nào công lý chưa soi sáng nơi đây.

(5) Nhưng có một điều mà tôi phải nói với những con người đang đứng trước ngưỡng cửa của lâu đài công lý, rằng trong quá trình lấy lại địa vị đáng có của chúng ta, chúng ta không được phép để bản thân phạm phải tội lỗi. Đừng thỏa mãn cơn khát tự do của chúng ta bằng cách uống chén hận thù và cay đắng. Chúng ta vĩnh viễn phải cư xử dựa trên nền tảng phẩm cách và nguyên tắc cao. Chúng ta không được cho phép cuộc kháng nghị sáng tạo của chúng ta trở nên bạo lực. Xin được nhắc lại rằng chúng ta phải nâng bản thân lên tới tầm cao mà sức mạnh vật chất có thể gặp được sức mạnh tâm hồn.

(6) Tinh thần chiến đấu mới đang sục sôi bên trong cộng đồng người da đen không được phép dẫn chúng ta tới việc ngờ vực toàn bộ tất cả người da trắng, bởi vì rất nhiều người anh em da trắng, những người có mặt ở đây ngày hôm nay, đã nhận ra rằng vận mệnh của tất cả chúng ta gắn liền với nhau, rằng tự do của tất cả chúng ta là không thể tách rời. Chúng ta không thể bước đi đơn độc.

(7) Chúng ta phải đảm bảo rằng chúng ta đang đồng hành cùng nhau. Chúng ta không thể quay lưng. Sẽ có những người hỏi, “Chừng nào thì các bạn mới hài lòng?” Chúng tôi sẽ không bao giờ hài lòng khi người da đen vẫn còn là nạn nhân của những hành động hung ác ghê tởm của cảnh sát. Chúng tôi sẽ không hài lòng, khi tấm thân mệt mỏi sau một quãng đường dài vẫn không thể tìm được nơi nghỉ ngơi trong các nhà nghỉ bên đường hay khách sạn trong thành phố. Chúng tôi sẽ không hài lòng khi những người da đen còn phải di chuyển từ khu tập trung da đen nhỏ tới khu tập trung da đen lớn hơn. Chúng tôi sẽ không hài lòng khi những đứa trẻ da đen bị tước đoạt nhân phẩm và tự trọng bởi những tấm biển “Chỉ dành cho người da trắng”. Chúng tôi sẽ không hài lòng khi một người da đen ở Mississippi không được bầu cử, khi một người da đen ở New York tin rằng anh chẳng có gì để bầu. Không, không, chúng tôi không hài lòng, và chúng tôi sẽ không hài lòng cho đến khi mưa công lý tuôn rơi cùng với dòng sông của chính nghĩa. [...]

(8) Đừng đắm chìm trong tuyệt vọng, tôi xin được chia sẻ với mọi người ở đây hôm nay, các bạn của tôi. Mặc dù chúng ta đang phải đối mặt với khó khăn của thực tại, tôi vẫn có một giấc mơ. Đó là giấc mơ bắt nguồn sâu thẳm từ giấc mơ của nước Mỹ.

(9) Tôi mơ rằng một ngày kia đất nước của chúng ta sẽ vươn lên và thực sự tồn tại với niềm tin: “Chúng tôi coi sự thật này là điều hiển nhiên: rằng con người được tạo ra bình đẳng.”(*)

(10) Tôi mơ rằng một ngày kia, trên những ngọn đồi đỏ ở Georgia, những người con của các nô lệ và những người con của các chủ nô sẽ cùng ngồi lại như những người anh em.

(11) Tôi mơ rằng một ngày kia, thậm chí cả những vùng đất khô cằn ngột ngạt trong bất công và đàn áp như Mississippi, cũng sẽ chuyển thành ốc đảo của tự do và công lý.

(12) Tôi mơ rằng sẽ có một ngày bốn đứa con của mình được sống trong một quốc gia, nơi chúng không bị đánh giá bởi màu da, mà được công nhận bởi phẩm cách của chúng.
Ngày hôm nay tôi có một giấc mơ. [...]

(Nguồn: https://trithucvn.org/van-hoa/dien-van-toi-co-mot-giac-mo-martin-luther-king.html)`,
        },
        {
          passage_id: 'P_READ_02',
          title: 'THẾ HỆ TRÍ THỨC THỜI ĐẠI MINH MỆNH (Câu 11 - 20)',
          content: `**THẾ HỆ TRÍ THỨC THỜI ĐẠI MINH MỆNH**

(0) Mỗi thời đại tạo ra thế hệ trí thức của riêng mình. Tầm nhìn, phẩm chất và vai trò của họ được đo bằng đóng góp cho sự phát triển của xã hội và các giá trị nhân văn.

(1) Đánh giá tầm vóc thời đại chính là việc đánh giá tầm cỡ, bản lĩnh, trí tuệ, khả năng sáng tạo của người trí thức và độ dấn thân của họ, nhằm mang tri thức của mình phục vụ cho sự phát triển xã hội. Vì thế, sứ mệnh cốt lõi của mỗi thế hệ trí thức là xác định và giải quyết vấn đề của thời đại mình. Việc không nhận thức được câu hỏi cốt lõi của thời đại, né tránh hay thất bại trong việc trả lời câu hỏi này hoàn toàn thuộc về trách nhiệm của thế hệ trí thức đó đối với thời đại của mình. Họ sẽ phải chịu trách nhiệm trước lịch sử và hậu thế.

(2) Bài viết này đề cập đến thế hệ trí thức xuất hiện dưới thời kỳ Minh Mệnh (1820-1841), cách họ xác định câu hỏi của thời đại mình và nỗ lực trả lời nó trong thực tiễn. Cũng như cách thức họ trưởng thành và phát triển với tinh thần “đổi mới sáng tạo” trong thời đại mình. Thành công cốt lõi của nhóm trí thức tiên phong trong những năm 1820-1841 là việc tham gia vào tổ chức lại hệ thống chính trị trung ương, xác lập thống nhất lãnh thổ và hành chính ở Việt Nam. Họ xứng đáng được gọi là “trí thức thời đại Minh Mệnh”, với các đại diện như Phan Huy Chú, Trương Đăng Quế, Hà Tông Quyền, Thân Văn Quyền, Phan Bá Đạt, Phan Huy Thực, Nguyễn Khoa Minh, Vũ Xuân Cẩn, Nguyễn Công Trứ, Phan Thanh Giản, Lê Đăng Doanh, Nguyễn Đăng Tuân, Nguyễn Tri Phương, Hoàng Quýnh… Họ định hình nền chính trị, xác lập tri thức thời đại và dấn thân nhằm duy trì trật tự và sự vận hành chính trị, thế hệ tinh hoa đầu tiên của Việt Nam ở thế kỷ XIX là nòng cốt của một dự án xây dựng nước Việt Nam hiện đại và để lại dấu ấn cực kỳ quan trọng trong tiến trình phát triển của lịch sử dân tộc.

(3) Xuất thân của họ rất đa dạng, từ những người có cha làm quan cho Tây Sơn như Trương Đăng Quế, những người thi đỗ hương cống trong khoa cuối thời Gia Long (1819) và các tiến sĩ, phó bảng thời Minh Mệnh. Họ là sản phẩm của một hệ thống đào tạo chặt chẽ, nghiêm ngặt. Khoa thi đình đầu tiên năm 1822, có 164 người tham dự, lấy đỗ 8 tiến sĩ. Họ tham gia vào một nền hành chính có sự cạnh tranh rất cao và tìm cách thăng tiến chủ yếu thông qua thể hiện năng lực của bản thân. Tất cả đều phải trải qua thử thách từ các vị trí bậc trung như tri huyện, tri phủ, làm việc tại Hàn Lâm Viện, các bộ hay trở thành thầy dạy cho các hoàng tử trong nhiều năm trước khi được Minh Mệnh cất nhắc lên các chức vụ cao hơn.

(4) Sau khi thi đỗ, các viên tiến sĩ sẽ được thử thách trong thời gian 2-8 năm, làm tri phủ ở các địa phương hay viên chức bậc trung tại các bộ. Hà Tông Quyền đỗ tiến sĩ 1822 (lúc 24 tuổi). Được cử đi làm tri phủ Tân Bình, tham hiệp Quảng Trị trước khi rút về làm việc tại các bộ và sau đó là Nội các. Sau sáu năm, đến 1828, Hà Quyền lên Hữu Thị lang Lễ bộ kiêm lĩnh Thái thường tự; năm 32 tuổi làm thự Hữu tham tri Công bộ (hàm 2B). Phan Bá Đạt đỗ tiến sĩ năm 1822 (lúc 29 tuổi), lên hàm 2B (tòng nhị phẩm) với chức Tham tri Hình bộ (38 tuổi) và Tả phó đô ngự sử (39 tuổi). Trong khi Trương Đăng Quế mất 8 năm đi dạy dỗ các hoàng tử (trong đó có nhà vua Thiệu Trị tương lai). Đến năm 1828, ông được bổ nhiệm làm quản lí Văn thư phòng, Tả thị lang Công bộ (1830), thự Thượng thư Binh bộ (1833). Như vậy trong vòng 14 năm, Trương Đăng Quế từ một hương cống lên đến hàm thượng thư (2A). Sự thăng tiến này chắc chắn xuất phát từ thành tích của ông trong việc đào tạo các hoàng tử và giúp ông lên chức thượng thư lúc 40 tuổi.

(5) Vào năm 1839, các quan chức cấp cao như Đăng Quế, Duy Phiên, Phạm Văn Điển, Tạ Quang Cự, Đặng Văn Thiêm, Lê Đăng Doanh dâng tấu nói rằng lương bổng của quan lại cấp cao thì đủ chi tiêu, nhưng từ ngũ phẩm trở xuống thì còn thiếu thốn, vì thế, xin được cắt giảm lương bổng của quan chức cấp cao để san xẻ cho quan chức cấp dưới. Minh Mệnh cho thực thi theo lời tấu. (ĐNTL, II, q. 207).

(6) Theo đó, một trong gần 300 viên tri huyện của Đại Nam, một năm nhận được 820 kg gạo. Thượng cấp của ông ta là quan tri phủ nhận được 984 kg, trong khi quan Tham tri (hàm thứ trưởng), một năm nhận được 4,9 tấn gạo. Nếu một gia đình bình thường gồm 4 người với mức tiêu thụ tối thiểu 1 kg gạo một người/ ngày thì con số này trong 1 năm là khoảng 1,5 tấn. Điều này cho thấy kể cả các viên tri phủ và huyện trở xuống thì hệ thống lương bổng này khá eo hẹp.

(7) Nếu so sánh bảng lương này với tiền hồi môn của trưởng công chúa là 30,000 và tiền cấp hàng năm cho hoàng tử tước công: 2.500 quan và 1.500 phương gạo (1818), hay tiền sắm lễ cưới cho con gái trưởng của hoàng tử tước công là 5,000 quan (1827), thì quả thực thu nhập hằng năm của quan lại là rất khiêm tốn. Mặc dù có thêm bổng và tiền dưỡng liêm, tuy nhiên thực tế cũng không giúp cải thiện điều kiện kinh tế của họ. Hoàng Quýnh, một người thân cận của Minh Mệnh từ lúc còn đang là hoàng tử, khi làm Tả thị lang bộ Lại (hàm 3A), được đưa vào làm Bố Chính Gia Định (1836), ông tâu nói: “Thần làm quan ở ngoài, nhà nghèo, con nhỏ, không trông vào đâu để có ăn. Vậy xin lưu số gạo lương ở nhà để nhà lĩnh dùng”. Minh Mệnh phê rằng: “Thưởng cho tiền 100 quan, gạo 100 phương, để cho con cái ăn. Trẫm vốn biết ngươi nghèo, cũng không trừ vào lương bổng của ngươi. Tính ngươi hấp tấp. Từ nay cần nên cẩn thận cho khỏi lỗi” (ĐNTL, II, q. 172). [..]

(Đăng trên tạp chí Tia sáng ngày 18/03/2018)`,
        },
      ],
      questions: [
        {
          question_id: 'R01',
          passage_id: 'P_READ_01',
          question_type: 'short_answer',
          content:
            'Hoàn thành nhận định sau bằng cách điền cụm từ không quá bốn tiếng có trong bài đọc vào chỗ trống.\nTrong văn bản Tôi có một giấc mơ, tác giả đã sử dụng biện pháp điệp ngữ, điệp cấu trúc câu tạo ra những điệp khúc dồn dập với âm hưởng mạnh mẽ, nhằm nhấn mạnh và thể hiện thái độ quyết liệt, tình cảm mạnh mẽ của mình về thực tế bất công của nạn _____ và khát vọng hòa bình, công lí.',
          input_type: 'text',
          correct_answer: 'phân biệt chủng tộc',
          accepted_answers: ['phân biệt chủng tộc'],
          explanation: 'Đoạn (3) nêu rõ thực tế bất công của nạn phân biệt chủng tộc.',
        },
        {
          question_id: 'R02',
          passage_id: 'P_READ_01',
          question_type: 'single_choice',
          content: 'Theo văn bản, điều gì sẽ xảy ra nếu như người da đen vẫn mãi không được công nhận quyền bình đẳng?',
          options: [
            { id: 'A', text: 'Người da đen sẽ nổi dậy và làm rung chuyển nền móng của nước Mỹ.' },
            { id: 'B', text: 'Người da đen sẽ tấn công vào tầng lớp quý tộc Mỹ.' },
            { id: 'C', text: 'Người da đen sẽ dùng vũ khí để nói chuyện với tầng lớp lãnh đạo Mỹ.' },
            { id: 'D', text: 'Người da đen sẽ phạm tội, khuynh đảo xã hội Mỹ.' },
          ],
          correct_answer: 'A',
          explanation: 'Đoạn (4): "Những cơn lốc của các cuộc nổi dậy sẽ làm rung chuyển nền móng của nước Mỹ chừng nào công lý chưa soi sáng nơi đây."',
        },
        {
          question_id: 'R03',
          passage_id: 'P_READ_01',
          question_type: 'single_choice',
          content: 'Theo đoạn trích, một trăm năm sau khi Tuyên ngôn Giải phóng Nô lệ ra đời thì cuộc sống của người da đen đã thay đổi như thế nào?\nChọn đáp án đúng nhất:',
          options: [
            { id: 'A', text: 'Đã có sự thay đổi, họ được bình đẳng với những người da trắng và da vàng.' },
            { id: 'B', text: 'Đã có sự thay đổi, họ được hỗ trợ nâng cao các lĩnh vực trong cuộc sống.' },
            { id: 'C', text: 'Không có sự thay đổi, họ vẫn sống khổ sở trong nạn phân biệt chủng tộc.' },
            { id: 'D', text: 'Không có sự sự thay đổi, họ vẫn một mình chống chọi với nạn đói.' },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn (3): một trăm năm sau cuộc sống của người da đen vẫn bị làm cho tàn tạ bởi gông xiềng của nạn phân biệt chủng tộc.',
        },
        {
          question_id: 'R04',
          passage_id: 'P_READ_01',
          question_type: 'single_choice',
          content: 'Hoàn thành câu hỏi bằng cách chọn đáp án Đúng hoặc Sai.\nTrong đoạn trích, tác giả đã nhắn nhủ đến người da đen cần sáng suốt trong quá trình đấu tranh và không nên “vơ đũa cả nắm”.',
          options: [
            { id: 'A', text: 'Đúng' },
            { id: 'B', text: 'Sai' },
          ],
          correct_answer: 'A',
          explanation: 'Đoạn (6): không được phép dẫn tới việc ngờ vực toàn bộ tất cả người da trắng.',
        },
        {
          question_id: 'R05',
          passage_id: 'P_READ_01',
          question_type: 'multiple_choice',
          content: 'Giấc mơ của tác giả được đề cập trong đoạn trích trên là gì? (Chọn 2 đáp án đúng)',
          options: [
            { id: 'A', text: 'Những người con của các nô lệ và những người con của các chủ nô sẽ cùng ngồi lại như những người anh em.' },
            { id: 'B', text: 'Những vùng đất khô cằn ngột ngạt trong bất công và đàn áp sẽ chuyển thành những thành phố giàu có và xa hoa.' },
            { id: 'C', text: 'Những người da đen sẽ trở nên giàu có, thoát kiếp nghèo khổ và nô lệ.' },
            { id: 'D', text: 'Bốn đứa con của tác giả được sống trong một quốc gia không bị đánh giá bởi màu da, mà được công nhận bởi phẩm cách.' },
          ],
          correct_answer: ['A', 'D'],
          explanation: 'Đoạn (10) và (12) tương ứng với đáp án A và D.',
        },
        {
          question_id: 'R06',
          passage_id: 'P_READ_01',
          question_type: 'single_choice',
          content: 'Hoàn thành câu hỏi bằng cách chọn đáp án đúng hoặc sai:\nTheo đoạn trích, một trăm năm sau khi Tuyên ngôn Giải phóng Nô lệ ra đời thì cuộc sống của người da đen không có sự thay đổi, họ vẫn một mình chống chọi với nạn đói.',
          options: [
            { id: 'A', text: 'Đúng' },
            { id: 'B', text: 'Sai' },
          ],
          correct_answer: 'B',
          explanation: 'Họ sống trong nghèo đói giữa đại dương thịnh vượng do phân biệt chủng tộc, không phải một mình chống chọi với nạn đói.',
        },
        {
          question_id: 'R07',
          passage_id: 'P_READ_01',
          question_type: 'short_answer',
          content:
            'Hoàn thành nhận định bằng cách điền từ ngữ không quá hai tiếng có trong bài đọc vào chỗ trống.\nVăn bản Tôi có một giấc mơ đã thể hiện sâu sắc ước mơ cháy bỏng - ước mơ công lí và _____ cho người da đen, ước mơ về một xã hội không còn nạn phân biệt chủng tộc để tất cả mọi người đều được đối xử bình đẳng và sống trong hạnh phúc.',
          input_type: 'text',
          correct_answer: 'tự do',
          accepted_answers: ['tự do'],
          explanation: 'Bài đọc nhấn mạnh khát vọng tự do và công lý cho người da đen.',
        },
        {
          question_id: 'R08',
          passage_id: 'P_READ_01',
          question_type: 'multiple_choice',
          content: 'Tác giả đã thuyết phục mọi người về sự tham gia của mình trong hoạt động tuần hành bằng cách nào? (Chọn hai đáp án đúng)',
          options: [
            { id: 'A', text: 'Dẫn ra cơ sở pháp lí về chống phân biệt chủng tộc.' },
            { id: 'B', text: 'Nêu lên tên tuổi uy tín và sự ảnh hưởng của mình đối với các hoạt động vì cộng đồng.' },
            { id: 'C', text: 'Đưa ra những thực tế trái ngược với tinh thần trong bản Tuyên ngôn của nước Mỹ.' },
            { id: 'D', text: 'Khuyên mọi người không được phép gây ra những hành động sai trái.' },
          ],
          correct_answer: ['C', 'D'],
          explanation: 'Tác giả đối chiếu thực tế với Tuyên ngôn và kêu gọi đấu tranh bất bạo động, giữ phẩm cách.',
        },
        {
          question_id: 'R09',
          passage_id: 'P_READ_01',
          question_type: 'drag_and_drop',
          content:
            'Từ thông tin của đoạn trích, hãy hoàn thành câu sau bằng cách kéo thả các từ vào đúng vị trí:\nTôi có một giấc mơ là một bài [blank_1] tiêu biểu và được quan tâm đặc biệt trong lịch sử Hoa Kỳ. Văn bản đã đem đến những thông tin hữu ích về một trong những vấn đề xã hội có ý nghĩa toàn cầu: nạn [blank_2] chủng tộc và phong trào chống phân biệt chủng tộc.',
          drag_pool: ['diễn văn', 'kì thị', 'phân biệt', 'tuyên ngôn'],
          correct_answer: { blank_1: 'diễn văn', blank_2: 'phân biệt' },
          explanation: 'Đây là bài diễn văn nổi tiếng về nạn phân biệt chủng tộc.',
        },
        {
          question_id: 'R10',
          passage_id: 'P_READ_01',
          question_type: 'drag_and_drop',
          content:
            'Từ thông tin của đoạn trích, hãy hoàn thành câu sau bằng cách kéo thả các ý vào đúng vị trí:\nCác nội dung được sắp xếp theo đúng thứ tự trước sau của bài đọc trên là:\n1. [blank_1]\n2. [blank_2]\n3. [blank_3]',
          drag_pool: [
            'Lí do tham gia cuộc tuần hành.',
            'Lời tuyên bố độc lập và ý chí bảo vệ chủ quyền của người da đen.',
            'Sự quyết tâm trong đấu tranh đòi quyền bình đẳng.',
            'Giấc mơ về quyền bình đẳng của người da đen.',
          ],
          correct_answer: {
            blank_1: 'Lí do tham gia cuộc tuần hành.',
            blank_2: 'Sự quyết tâm trong đấu tranh đòi quyền bình đẳng.',
            blank_3: 'Giấc mơ về quyền bình đẳng của người da đen.',
          },
          explanation: 'Thứ tự mạch bài: (1-3) Lí do tham gia; (4-7) Quyết tâm đấu tranh; (8-12) Giấc mơ bình đẳng.',
        },
        {
          question_id: 'R11',
          passage_id: 'P_READ_02',
          question_type: 'drag_and_drop',
          content:
            'Hãy hoàn thành câu sau bằng cách kéo thả các từ vào đúng vị trí:\nDưới thời kì Minh Mệnh, các viên tiến sĩ sẽ có thời gian thử thách liên tục [blank_1] tại các địa phương hoặc các bộ, như trường hợp [blank_2] đỗ tiến sĩ từ năm 29 tuổi nhưng sau 10 năm mới trở thành Tả phó đô ngự sự, hay như, Trương Đăng Quế mất 08 năm để tham gia dạy học cho các [blank_3] và đến năm 1833 thì trở thành Thượng thư Binh bộ.',
          drag_pool: ['từ 2 đến 8 năm', 'vua Thiệu Trị', 'Phan Bá Đạt', 'hoàng tử'],
          correct_answer: { blank_1: 'từ 2 đến 8 năm', blank_2: 'Phan Bá Đạt', blank_3: 'hoàng tử' },
          explanation: 'Theo đoạn (4): thử thách 2-8 năm, Phan Bá Đạt đỗ năm 29 tuổi, Trương Đăng Quế dạy các hoàng tử.',
        },
        {
          question_id: 'R12',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Đối tượng được nhắc tới trong bài viết trên là ai?',
          options: [
            { id: 'A', text: 'Những người làm quan dưới thời kì phong kiến.' },
            { id: 'B', text: 'Tầng lớp tri thức Tây học của Việt Nam đầu thế kỷ XX.' },
            { id: 'C', text: 'Những người văn hay chữ tốt ở thời kì vua Tự Đức.' },
            { id: 'D', text: 'Người học cao, đỗ đạt thời kì vua Minh Mạng trị vì.' },
          ],
          correct_answer: 'D',
          explanation: 'Bài viết đề cập đến thế hệ trí thức thời kỳ Minh Mệnh (1820-1841).',
        },
        {
          question_id: 'R13',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Theo nội dung trong văn bản, nếu theo chính sách ban hành lúc đầu thì mỗi năm quan tri phủ sẽ được nhận:',
          options: [
            { id: 'A', text: 'Gần một tấn gạo.' },
            { id: 'B', text: 'Khoảng 820kg gạo.' },
            { id: 'C', text: 'Gần 2500 quan tiền.' },
            { id: 'D', text: 'Khoảng 1,5 tấn gạo.' },
          ],
          correct_answer: 'A',
          explanation: 'Đoạn (6): quan tri phủ nhận được 984 kg gạo/năm, tức gần một tấn gạo.',
        },
        {
          question_id: 'R14',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Theo tác giả, vai trò của con người đối với thời đại là gì?',
          options: [
            { id: 'A', text: 'Có đóng góp cho sự phát triển đất nước trên mọi lĩnh vực.' },
            { id: 'B', text: 'Nhận thức rõ về yêu cầu, vị thế của mỗi cá nhân với cộng đồng.' },
            { id: 'C', text: 'Dấn thân và sẵn sàng tham gia vào quá trình đổi mới đất nước.' },
            { id: 'D', text: 'Xác lập hệ thống chính trị và mở rộng phạm vi lãnh thổ.' },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn (1) & (2): dấn thân, xác định và giải quyết vấn đề thời đại với tinh thần đổi mới sáng tạo.',
        },
        {
          question_id: 'R15',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Dưới thời kì nhà Nguyễn, tất cả các công chúa khi đi lấy chồng đều được nhận khoản tiền hồi môn là 30,000 quan tiền và mỗi năm được cấp thêm 1.500 phương gạo là đúng hay sai?',
          options: [
            { id: 'A', text: 'Đúng.' },
            { id: 'B', text: 'Sai.' },
          ],
          correct_answer: 'B',
          explanation: 'Đoạn (7): 30.000 là tiền hồi môn của trưởng công chúa, còn 2.500 quan và 1.500 phương gạo là tiền cấp hàng năm cho hoàng tử tước công.',
        },
        {
          question_id: 'R16',
          passage_id: 'P_READ_02',
          question_type: 'short_answer',
          content:
            'Tìm cụm từ đúng trong đoạn [3] để hoàn thành câu văn sau:\nTầng lớp tri thức dưới thời kì Minh Mệnh có xuất thân rất đa dạng, từ những người thi đỗ hương cống thời Gia Long tới trường hợp như _____ có cha làm quan dưới thời đại Tây Sơn; họ đều có những suy nghĩ tân tiến, năng lực vượt trội, trải qua nhiều thử thách, giữ nhiều cương vị khác nhau trong cung.',
          input_type: 'text',
          correct_answer: 'Trương Đăng Quế',
          accepted_answers: ['Trương Đăng Quế'],
          explanation: 'Đoạn (3): "từ những người có cha làm quan cho Tây Sơn như Trương Đăng Quế".',
        },
        {
          question_id: 'R17',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Hoàng Quýnh được cử làm Bố Chính Gia Định vào năm:',
          options: [
            { id: 'A', text: '1818.' },
            { id: 'B', text: '1827.' },
            { id: 'C', text: '1836.' },
            { id: 'D', text: '1839.' },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn (7): "được đưa vào làm Bố Chính Gia Định (1836)".',
        },
        {
          question_id: 'R18',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Theo thông tin ở đoạn [5], các quan trong triều thấy việc cấp phát lương bổng không phù hợp nên đã dâng tấu xin vua xem xét lại để đảm bảo chi tiêu cho mọi phẩm trật là đúng hay sai?',
          options: [
            { id: 'A', text: 'Đúng.' },
            { id: 'B', text: 'Sai.' },
          ],
          correct_answer: 'A',
          explanation: 'Đoạn (5) nêu các quan cấp cao dâng tấu xin cắt giảm lương bổng của mình để san xẻ cho quan chức từ ngũ phẩm trở xuống.',
        },
        {
          question_id: 'R19',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Câu nào sau đây diễn tả đúng nội dung của đoạn [7] trong văn bản?',
          options: [
            { id: 'A', text: 'Bổng lộc của vua quan dưới thời kì Minh Mệnh không được chia theo phẩm mà theo sự đóng góp của người đó cho đất nước.' },
            { id: 'B', text: 'Gia đình chỉ cần có một người làm quan thì sẽ đủ lương thực để sử dụng, không cần tham gia lao động ở các ngành khác.' },
            { id: 'C', text: 'Số lương bổ, dưỡng liêm của quan lại trên thực tế không đủ để chi tiêu, sinh hoạt nên dù ở phẩm bậc trung cũng rất nghèo.' },
            { id: 'D', text: 'Vua Minh Mệnh là người thức thời, khi thấy quan lại khó khăn luôn chủ động ban thêm bổng lộc để họ đảm bảo cuộc sống.' },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn (7) dẫn chứng thực tế thu nhập quan lại khiêm tốn, có thêm tiền dưỡng liêm vẫn không đủ cải thiện kinh tế (như Hoàng Quýnh hàm 3A vẫn nghèo).',
        },
        {
          question_id: 'R20',
          passage_id: 'P_READ_02',
          question_type: 'single_choice',
          content: 'Nội dung chính của văn bản là:',
          options: [
            { id: 'A', text: 'Mỗi giai đoạn của đất nước đều tạo nên những nhân tài, tầng lớp trí thức với tầm nhìn và vai trò khác biệt.' },
            { id: 'B', text: 'Dưới thời kì vua Minh Mệnh, tầng lớp trí thức được trọng dụng nhưng nhiều đãi ngộ còn chưa hợp lí.' },
            { id: 'C', text: 'Thế kỉ XIX, tuy đất nước còn nhiều khó khăn nhưng nhà Nguyễn luôn tổ chức các kì thi tuyển chọn nhân tài.' },
            { id: 'D', text: 'Ngay từ thời kì nhà Nguyễn, triều đình đã có những nghiên cứu lớn về kinh tế và bổng lộc cho quan lại.' },
          ],
          correct_answer: 'B',
          explanation: 'Văn bản trình bày về đội ngũ trí thức thời Minh Mệnh: được trọng dụng, thăng tiến qua năng lực nhưng hệ thống lương bổng còn eo hẹp.',
        },
      ],
    },
    {
      section_id: 'SCIENTIFIC_THINKING',
      section_name: 'Phần 3: Tư duy Khoa học',
      duration_minutes: 60,
      passages: [
        {
          passage_id: 'P_SCI_01',
          title: 'CATECHIN (Câu 1 - 5)',
          content: `**CATECHIN**

Catechin là một hợp chất Flavanol, cấu trúc hóa học $C_6 - C_3 - C_6$, tương ứng với sự thay thế 2-phenyl bằng benzopyran và pyron. Đây là một chất chống oxy hóa, có nhiều trong lá của cây trà. Ngoài ra, chúng còn được tìm thấy trong thực phẩm khác như rượu vang đỏ, sô cô la, dâu, táo với lượng nhỏ.

*(Hình 1. Công thức cấu tạo của catechin — xem hình đính kèm)*

Hàm lượng catechin trong lá trà ảnh hưởng đến độ đắng, hương vị, màu sắc của lá trà. So sánh thành phần catechin của lá trà tươi theo vị trí nhổ của chúng tính bằng $mg/g$ dung dịch trà được pha bởi $1g$ lá tươi khô với $50g$ nước (hay $2g$ đến $100ml$), một tách trà xanh đóng chai chứa trung bình $13mg/100ml$ trong khi một tách trà mới pha thông thường có thể cung cấp hơn $133mg/100ml$.

Trong sản xuất trà mịn hơn, một chồi và hai lá non ngay lập tức tạo thành một chùm (đường màu đỏ trong mô phỏng). Điều này trái ngược hoàn toàn với việc thu hoạch bằng máy, trong đó hàng rào bụi chè được cắt giảm đồng đều khoảng $5cm$. Lá, cành, quả và hoa được cắt nhỏ cho vào túi thu gom. Trong một nghiên cứu được thực hiện ở Đài Loan, nơi đánh giá hàm lượng catechin trong các lá khác nhau theo vị trí đầu cành của chúng, mỗi lá trong số 3 lá non nhất chứa từ $38$ đến $43mg/g$ flavonoid trên mỗi gam chất lỏng trà, tức là $1900 \\sim 2150mg$ mỗi $100ml$. Sẽ có một số hao hụt khi lá tươi được sản xuất, nhưng khoảng $18 \\sim 90\\%$ catechin trong trà có thể hòa tan trong quá trình pha trà thông thường, con số này vẫn gấp vài trăm lần so với trà đóng chai!

**Bảng 1. Hàm lượng một số chất có trong lá trà**

<table><tr><th>Lá</th><th>EGCG</th><th>EGC</th><th>ECG</th><th>EC</th><th>Catechin</th><th>$\\sum$ Flavonoid</th></tr><tr><td>$1$</td><td>$8,6$</td><td>$4,3$</td><td>$1$</td><td>$0,8$</td><td>$4,8$</td><td>$19,5$</td></tr><tr><td>$2$</td><td>$21$</td><td>$4$</td><td>$4,9$</td><td>$1,6$</td><td>$6,5$</td><td>$38$</td></tr><tr><td>$3$</td><td>$29,4$</td><td>$2,3$</td><td>$5,2$</td><td>$0,1$</td><td>$3$</td><td>$40$</td></tr><tr><td>$4$</td><td>$27,1$</td><td>$4,1$</td><td>$5,7$</td><td>$1,3$</td><td>$5,1$</td><td>$43,3$</td></tr><tr><td>$5$</td><td>$11,6$</td><td>$2,7$</td><td>$2,9$</td><td>$0,5$</td><td>$5,0$</td><td>$22,7$</td></tr></table>`,
          images: [imgs.sci_p1_fig1, imgs.sci_p1_fig2],
        },
        {
          passage_id: 'P_SCI_02',
          title: 'TỔN HAO ĐIỆN NĂNG TRÊN ĐƯỜNG DÂY TRUYỀN TẢI (Câu 6 - 10)',
          content: `**TỔN HAO ĐIỆN NĂNG TRÊN ĐƯỜNG DÂY TRUYỀN TẢI**

Như chúng ta đã biết, đất nước ta tự hào vì đã làm được điều không tưởng - điều mà lúc đó các siêu cường quốc cũng không mơ tới - xây dựng đường dây cao áp $500kV$ nối liền 2 đầu Nam-Bắc của Tổ quốc. Tuy nhiên, điện áp chúng ta sử dụng trong hộ gia đình chỉ cần điện áp $220V$. Vậy phải chăng việc xây dựng nên những đường dây cao áp, những trạm biến áp chỉ là một sự thừa thãi và khoa trương không cần thiết? Câu trả lời chắc chắn là không! Như chúng ta đã biết, điện năng khi truyền tải đi xa sẽ có một sự hao phí nhất định do hiện tượng tỏa nhiệt trên đường dây.

- Công suất tỏa nhiệt này được tính bằng định luật Joule-Lenz như sau: $P_{hp} = I^2 R$
- Lại có công suất cần truyền tải của nguồn phát điện là: $P = U \\cdot I \\Rightarrow I = \\frac{P}{U}$
- Từ các công thức trên, ta thu được công thức tính công suất hao phí do tỏa nhiệt trên đường dây truyền tải như sau: $P_{hp} = \\frac{P^2}{U^2}R$

Trong đó:
- $P_{hp}$: Công suất hao phí do tỏa nhiệt trên đường dây ($W$).
- $P$: Công suất cần truyền tải của nguồn phát ($W$).
- $U$: Hiệu điện thế ($V$).
- $I$: Cường độ dòng điện ($A$).
- $R$: Điện trở đường dây ($\\Omega$).`,
        },
        {
          passage_id: 'P_SCI_03',
          title: 'THÍ NGHIỆM DI CHUYỂN CÁC CHẤT QUA MÀNG (Câu 11 - 15)',
          content: `**THÍ NGHIỆM DI CHUYỂN CÁC CHẤT QUA MÀNG**

Dưới đây là một thí nghiệm để tìm hiểu sự di chuyển của các chất qua màng. Được biết, nước sẽ di chuyển từ nơi có thế nước cao đến thế nước thấp, chất tan sẽ đi từ nơi có áp suất thẩm thấu cao tới nơi có áp suất thẩm thấu thấp và ngược lại.

Thí nghiệm được tiến hành như sau:
- Cho vào ba cốc đựng lần lượt như sau: cốc 1 ($200ml$ nước cất), cốc 2 ($200ml$ dung dịch muối $10\\%$) và cốc 3 ($200ml$ dung dịch muối $20\\%$)
- Chuẩn bị ba quả trứng A, B, C (đã bóc vỏ, cùng kích thước) và đo khối lượng ban đầu của từng quả.
- Thả quả trứng A vào cốc 1, quả trứng B vào cốc 2, quả trứng C vào cốc 3 được mô tả như hình bên; để yên trong một khoảng thời gian nhất định.
- Lấy ba quả trứng A, B, C ra khỏi cốc và đo lại khối lượng của từng quả thu được kết quả như bảng sau:

<table><tr><th>Trứng</th><th>A</th><th>B</th><th>C</th></tr><tr><td>Khối lượng lúc sau (g) - Khối lượng ban đầu (g)</td><td>$0,2$</td><td>$-1,6$</td><td>$?$</td></tr></table>

Biết rằng, trong quá trình đo khối lượng quả trứng thì người làm thí nghiệm đã vô tình làm vỡ dẫn đến quả trứng C không đo được khối lượng và được đặt ký hiệu là ”?”`,
          images: [imgs.sci_p3_beakers],
        },
        {
          passage_id: 'P_SCI_04',
          title: 'CHUYỂN ĐỘNG TRÒN ĐỀU (Câu 16 - 20)',
          content: `**CHUYỂN ĐỘNG TRÒN ĐỀU**

Chuyển động tròn đều là chuyển động có gia tốc và gia tốc trong chuyển động tròn đều luôn hướng vào tâm của quỹ đạo nên gọi là gia tốc hướng tâm ($a_{ht}$) ta có: $a_{ht} = \\frac{v^2}{r} = r\\omega^2$ trong đó $\\omega$ là tốc độ góc của chuyển động tròn, đo bằng góc mà bán kính $OM = R$ quét được trong một đơn vị thời gian, là đại lượng không đổi; $v$ là tốc độ dài luôn có độ lớn không đổi và luôn có phương tiếp tuyến với đường tròn quỹ đạo, $r$ là bán kính quỹ đạo.

Lực hướng tâm là tổng hợp của tất cả ngoại lực tác dụng lên vật chuyển động tròn. Khi đó lực hướng tâm ($F_{ht}$) được tính bằng công thức: $\\vec{F}_{ht} = \\vec{a}_{ht} \\cdot m = \\sum \\vec{F}_{nl}$ (trong đó $m$ là khối lượng của vật).

Trong chuyển động tròn, ta còn cần nói tới 1 lực nữa, đó là lực ly tâm. Lực ly tâm là một lực quán tính xuất hiện trên mọi vật nằm yên trong hệ quy chiếu quay so với một hệ quy chiếu quán tính. Nó là hệ quả của trường gia tốc, xuất hiện trong hệ quy chiếu phi quán tính mà trong trường hợp này là hệ quy chiếu quay. Hay nói cách khác, lực li tâm ($F_{lt}$) là lực đối của lực hướng tâm: $\\vec{F}_{ht} = -\\vec{F}_{lt}$.`,
        },
        {
          passage_id: 'P_SCI_05',
          title: 'HẰNG SỐ CÂN BẰNG (Câu 21 - 25)',
          content: `**HẰNG SỐ CÂN BẰNG**

Phản ứng hóa học xảy ra theo hai chiều ngược nhau trong cùng một điều kiện được gọi là phản ứng thuận nghịch, biểu diễn bằng mũi tên hai chiều:

$$aA + bB \\rightleftharpoons cC + dD$$

Chiều từ trái sang phải là chiều phản ứng thuận, chiều từ phải sang trái là chiều phản ứng nghịch. Đến một thời điểm, khi tốc độ phản ứng thuận bằng với tốc độ phản ứng nghịch, phản ứng thuận nghịch sẽ đạt tới trạng thái cân bằng. Nồng độ của các chất ở trạng thái cân bằng là không đổi, được biểu diễn thông qua biểu thức hằng số cân bằng như sau:

$$K_C = \\frac{[C]^c \\cdot [D]^d}{[A]^a \\cdot [B]^b}$$

Trong đó: $[A], [B], [C], [D]$ là nồng độ mol của các chất $A, B, C, D$ ở trạng thái cân bằng $a, b, c, d$ là hệ số tỉ lượng của các chất trong phương trình hóa học của phản ứng.

Đối với các phản ứng có chất rắn tham gia, không biểu diễn nồng độ của chất rắn trong biểu thức hằng số cân bằng.

Hằng số cân bằng $K_C$ phụ thuộc vào bản chất của phản ứng và nhiệt độ. Người ta nhận thấy, sự thay đổi của các yếu tố như nồng độ, áp suất, nhiệt độ sẽ làm cho cân bằng chuyển dịch tuân theo nguyên lý Le Chatelier: Một phản ứng thuận nghịch đang ở trạng thái cân bằng, khi chịu một tác động bên ngoài làm thay đổi nồng độ, nhiệt độ, áp suất thì cân bằng sẽ chuyển dịch theo chiều làm giảm tác động bên ngoài đó.`,
        },
        {
          passage_id: 'P_SCI_06',
          title: 'HIỆU ỨNG CỔ CHAI (Câu 26 - 30)',
          content: `**HIỆU ỨNG CỔ CHAI**

Phiêu bạt di truyền hay yếu tố ngẫu nhiên bao gồm 2 hiệu ứng: kẻ sáng lập và cổ chai. Hình dưới phản ánh riêng hiệu ứng cổ chai. Đây là hiện tượng số lượng cá thể của quần thể giảm đột ngột do tác động của các yếu tố như thiên tai, nạn săn bắt, khai thác quá mức.

Dưới tác động đó, sự sống sót hoặc chết của các cá thể xảy ra ngẫu nhiên, không liên quan đến khả năng sinh sản hoặc thích nghi với môi trường. Quần thể còn lại sau hiệu ứng ”cổ chai” sẽ có cấu trúc di truyền khác biệt so với quần thể ban đầu. Sau khi hiệu ứng cổ chai xảy ra, quần thể có thể chỉ còn lại allele lặn. Đây cũng chính là nhân tố di truyền làm thay đổi tần số allele và thành phần kiểu gen một cách đột ngột trong quần thể.

Ví dụ trong quần thể hươu: Một quần thể hươu sinh sống trong khu rừng X với số lượng ban đầu khoảng $2000$ cá thể. Do cháy rừng bất ngờ, chỉ còn lại $50$ cá thể sống sót, trong đó phần lớn mang đặc điểm màu lông sáng. Điều đặc biệt là sự sống sót này hoàn toàn ngẫu nhiên, không liên quan đến khả năng chống chịu hay thích nghi với môi trường. Sau khi rừng hồi phục, số lượng hươu tăng lên lại hàng trăm cá thể, nhưng đa phần có màu lông sáng, khác biệt rõ so với quần thể ban đầu vốn có sự đa dạng cả về lông sáng, lông sẫm và lông đốm.`,
          images: [imgs.sci_p6_bottleneck],
        },
        {
          passage_id: 'P_SCI_07',
          title: 'GLUCOSE (Câu 31 - 35)',
          content: `**GLUCOSE**

Glucose là một monosaccharide với công thức phân tử $C_6H_{12}O_6$, tồn tại trong điều kiện thường ở dạng rắn, không màu và có vị ngọt. Hợp chất này tồn tại trong các cơ thể sống, là sản phẩm của quá trình quang hợp và là một trong những nguồn cung cấp năng lượng chính trực tiếp cho tế bào, cơ thể có thể sử dụng ngay lập tức khi chất này đi vào máu. Đây là một trong những hợp chất hóa học quan trọng, giữ vai trò trung tâm trong hóa sinh học và đời sống. Các thử nghiệm cho thấy glucose tồn tại dưới 2 dạng thường gặp là dạng mạch thẳng và 2 dạng vòng 6 cạnh.

Chính nhờ cấu trúc đặc biệt mà glucose cũng có những tính chất hóa học vô cùng đa dạng. Ngoài những tính chất hóa học thông thường của các nhóm chức như alcohol ($-OH$), aldehyde ($-CHO$),... dạng vòng của glucose còn có khả năng phản ứng với methyl alcohol (xúc tác $HCl$ khan) tạo thành $\\text{methyl}-\\alpha/\\beta-\\text{glucoside} + H_2O$.

Ở điều kiện nhiệt độ cao ($60 - 70^\\circ\\text{C}$), các aldehyde nói chung và glucose nói riêng có phản ứng tráng bạc như sau:

$$HCHO \\xrightarrow{+AgNO_3/NH_3} (NH_4)_2CO_3 + 4Ag$$
$$\\underbrace{RCHO}_{R \\ne H} \\xrightarrow{+AgNO_3/NH_3} RCOONH_4 + 2Ag$$

Trong thực tiễn, glucose không chỉ là nguồn năng lượng thiết yếu cho cơ thể sống mà còn được ứng dụng rộng rãi trong đời sống và công nghiệp. Trong công nghiệp thực phẩm, glucose tạo vị ngọt dịu, ít gắt, đồng thời cải thiện cấu trúc và độ ổn định của sản phẩm. Ngoài ra, glucose còn là nguyên liệu quan trọng trong sản xuất rượu etylic, acid hữu cơ và nhiều chế phẩm sinh học khác.`,
          images: [imgs.sci_p7_glucose, imgs.sci_p7_glucoside],
        },
        {
          passage_id: 'P_SCI_08',
          title: 'BÌNH MOKA (Câu 36 - 40)',
          content: `**BÌNH MOKA**

Bình moka, còn được gọi là máy pha cà phê espresso trên bếp, sử dụng vật lý cơ bản để tạo ra một tách cà phê được pha hoàn hảo. Nó bao gồm ba ngăn: một cho nước, một cho bột cà phê và một ngăn chứa cà phê đã pha.

Khi đặt nồi moka lên bếp, nước nóng lên và sinh ra hơi nước làm tăng áp suất trong khoang dưới cùng và đẩy nước lên qua ống dẫn vào khoang chứa cà phê bột. Áp suất trong khoang chứa nước của bình chỉ đạt $1,5\\text{ bar}$, không bằng $9\\text{ bar}$ đạt được ở các máy pha cà phê Espresso truyền thống. Tuy nhiên, với sự đơn giản trong thiết kế, khả năng di động cũng như việc sử dụng được các nguồn nhiệt khác nhau đặc biệt khả năng tạo ra những tách cà phê chất lượng đã khiến nó trở thành một chiếc máy pha cà phê tiện ích mà bạn nên trải nghiệm.

Để bình pha hoạt động bình thường thì bình chứa dưới phải có không khí $V_0$. Tổng áp suất khí trong bình chứa được cho bởi phương trình: $p = p_{\\text{nuoc}} + p_{\\text{khi}}$.

Cả áp suất không khí và áp suất hơi đều phụ thuộc vào nhiệt độ. Không khí có thể được coi là khí lý tưởng, nhưng áp suất hơi đối với hơi nước phải được tăng lên theo bảng sau:

**Bảng 1. Áp suất hơi nước theo nhiệt độ**

<table><tr><th>Nhiệt độ (°C)</th><th>Áp suất hơi ($kPa$)</th></tr><tr><td>$20$</td><td>$2,34$</td></tr><tr><td>$30$</td><td>$4,26$</td></tr><tr><td>$40$</td><td>$7,38$</td></tr><tr><td>$50$</td><td>$12,34$</td></tr><tr><td>$60$</td><td>$19,93$</td></tr><tr><td>$70$</td><td>$31,18$</td></tr><tr><td>$80$</td><td>$47,37$</td></tr><tr><td>$90$</td><td>$70,12$</td></tr><tr><td>$100$</td><td>$101,32$</td></tr></table>

*(Hình 2. Lượng nước đã được dịch chuyển lên theo nhiệt độ — Các đường cong khác nhau thể hiện thể tích không khí ban đầu ở bình chứa phía dưới $V_0$ khác nhau. Hình 3. Đồ thị chỉ ra sự phụ thuộc của nhiệt độ và năng lượng mà khối nước đá ở bình dưới nhận được.)*`,
          images: [imgs.sci_p8_moka, imgs.sci_p8_fig2, imgs.sci_p8_fig3],
        },
      ],
      questions: [
        // Passage 1: Catechin (1-5)
        {
          question_id: 'S01',
          passage_id: 'P_SCI_01',
          question_type: 'short_answer',
          content: 'Điền số nguyên thích hợp vào chỗ trống\nThành phần phần trăm theo khối lượng của nguyên tố $C$ có trong catechin là _____ $\\%$.',
          input_type: 'number',
          correct_answer: '62',
          accepted_answers: ['62', '62,1', '62.1'],
          explanation: 'Catechin có CTPT $C_{15}H_{14}O_6$ ($M = 290$). $\\%m_C = \\frac{15 \\cdot 12}{290} \\cdot 100\\% \\approx 62,07\\% \\approx 62\\%$.',
        },
        {
          question_id: 'S02',
          passage_id: 'P_SCI_01',
          question_type: 'true_false',
          content: 'Các nhận định dưới đây là đúng hay sai?',
          sub_items: [
            { id: 'a', text: 'Cùng một lượng catechin có khả năng phản ứng với lượng $NaOH$ hoặc $Na$ như nhau.', correct_answer: false },
            { id: 'b', text: 'Catechin có khả năng làm đổi màu quỳ tím thành hồng.', correct_answer: false },
            { id: 'c', text: 'Catechin có công thức phân tử trùng với công thức phân tử đơn giản nhất.', correct_answer: true },
            { id: 'd', text: 'Nhóm $-OH$ trong catechin đều là nhóm $-OH$ của nhóm chức phenol.', correct_answer: false },
            { id: 'e', text: 'Lá trà càng già thì hàm lượng catechin càng cao.', correct_answer: false },
          ],
          explanation: 'Catechin ($C_{15}H_{14}O_6$) có 4 nhóm OH phenol và 1 nhóm OH ancol, nên tác dụng $Na$ (5 mol) khác $NaOH$ (4 mol). Không đổi màu quỳ tím. CTĐGN trùng CTPT.',
        },
        {
          question_id: 'S03',
          passage_id: 'P_SCI_01',
          question_type: 'single_choice',
          content:
            'Theo văn bản, khoảng $18\\%$ đến $90\\%$ catechin trong trà có thể hòa tan trong quá trình pha trà thông thường. Giả sử $100g$ lá trà tươi chứa $40mg/g$ catechin, hãy tính lượng catechin tối thiểu và tối đa có thể được chiết xuất khi pha trà.',
          options: [
            { id: 'A', text: 'Tối thiểu: $720mg$; Tối đa: $3600mg$.' },
            { id: 'B', text: 'Tối thiểu: $7200mg$; Tối đa: $3600mg$.' },
            { id: 'C', text: 'Tối thiểu: $72mg$; Tối đa: $360mg$.' },
            { id: 'D', text: 'Tối thiểu: $180mg$; Tối đa: $900mg$.' },
          ],
          correct_answer: 'A',
          explanation: 'Tổng catechin $= 100 \\cdot 40 = 4000\\text{ mg}$. Tối thiểu $18\\% \\cdot 4000 = 720\\text{ mg}$; tối đa $90\\% \\cdot 4000 = 3600\\text{ mg}$.',
        },
        {
          question_id: 'S04',
          passage_id: 'P_SCI_01',
          question_type: 'single_choice',
          content: 'Để thu hoạch lá trà chất lượng, người ta cần',
          options: [
            { id: 'A', text: 'thu hoạch lá trà bằng máy, cho năng suất cao.' },
            { id: 'B', text: 'thu hoạch lá trà bằng tay cho năng suất cao.' },
            { id: 'C', text: 'thu hoạch lá trà bằng máy để thu hoạch được ở búp trà.' },
            { id: 'D', text: 'thu hoạch lá trà bằng tay để thu hoạch được búp trà.' },
          ],
          correct_answer: 'D',
          explanation: 'Thu hoạch bằng tay lấy được 1 chồi và 2 lá non (búp trà) có hàm lượng flavonoid cao nhất.',
        },
        {
          question_id: 'S05',
          passage_id: 'P_SCI_01',
          question_type: 'short_answer',
          content:
            'Điền số thích hợp vào chỗ trống\nMột ấm trà xanh có dung tích là $300ml$ thì lượng flavonoid nhiều nhất có thể có trong ấm trà là _____ $mg$.',
          input_type: 'number',
          correct_answer: '6450',
          accepted_answers: ['6450'],
          explanation: 'Theo bài, tối đa $2150\\text{ mg}$ mỗi $100ml$, nên $300ml$ chứa tối đa $3 \\cdot 2150 = 6450\\text{ mg}$.',
        },
        // Passage 2: Tổn hao điện năng (6-10)
        {
          question_id: 'S06',
          passage_id: 'P_SCI_02',
          question_type: 'single_choice',
          content:
            'Chọn đáp án đúng trong các đáp án dưới đây:\nTừ các mối liên hệ trên, hãy cho biết công suất hao phí do tỏa nhiệt trên đường dây tải điện tỉ lệ nghịch với đại lượng nào dưới đây, từ đó rút ra được để giảm công suất hao phí, ta cần tăng đại lượng này:',
          options: [
            { id: 'A', text: 'Công suất truyền tải.' },
            { id: 'B', text: 'Bình phương công suất truyền tải.' },
            { id: 'C', text: 'Hiệu điện thế truyền tải.' },
            { id: 'D', text: 'Bình phương hiệu điện thế truyền tải.' },
          ],
          correct_answer: 'D',
          explanation: '$P_{hp} = \\frac{P^2}{U^2}R$ tỉ lệ nghịch với $U^2$ (bình phương hiệu điện thế truyền tải).',
        },
        {
          question_id: 'S07',
          passage_id: 'P_SCI_02',
          question_type: 'true_false',
          content: 'Chọn đúng hoặc sai cho các nhận định sau:',
          sub_items: [
            { id: 'a', text: 'Một trong những cách để tăng hiệu điện thế chính là sử dụng các máy biến áp.', correct_answer: true },
            { id: 'b', text: 'Giữ nguyên công suất truyền tải, khi hiệu điện thế tăng lên $10$ lần, công suất hao phí sẽ giảm đi $10$ lần.', correct_answer: false },
            { id: 'c', text: 'Trên thực tế, có thể thay thế dây nhôm trên đường dây truyền tải cao thế thành những vật liệu dẫn điện tốt hơn như bạc, đồng để làm giảm điện trở cũng như hao phí.', correct_answer: false },
            { id: 'd', text: 'Dù được coi là gây tốn kém và hao phí trong việc truyền tải điện, lượng nhiệt tỏa ra do hao phí cũng có thể trở thành nguồn năng lượng có ích ở một số thiết bị điện.', correct_answer: true },
          ],
          explanation: 'b) Giảm $10^2 = 100$ lần. c) Không khả thi về chi phí và trọng lượng trên đường dây cao thế.',
        },
        {
          question_id: 'S08',
          passage_id: 'P_SCI_02',
          question_type: 'single_choice',
          content: 'Nếu giữ nguyên công suất truyền tải, việc tăng cường độ dòng điện cũng sẽ giúp giảm hao phí trên đường dây?',
          options: [
            { id: 'A', text: 'Đúng.' },
            { id: 'B', text: 'Sai.' },
          ],
          correct_answer: 'B',
          explanation: '$P_{hp} = I^2 R$, tăng $I$ làm tăng hao phí.',
        },
        {
          question_id: 'S09',
          passage_id: 'P_SCI_02',
          question_type: 'short_answer',
          content:
            'Dựa vào thông tin dưới đây để trả lời các câu hỏi từ 9 đến 10:\nMột nhà máy điện cần truyền tải công suất $P = 500MW$ đi xa bằng đường dây được làm bằng nhôm có bán kính $8mm$, điện trở suất $\\rho = 2,82 \\cdot 10^{-8}\\Omega \\cdot m$ và độ dài toàn bộ dây là $L = 100km$. Tổng điện trở của đường dây này là _____ $\\Omega$ (làm tròn đến hàng phần nguyên).',
          input_type: 'number',
          correct_answer: '14',
          accepted_answers: ['14'],
          explanation: '$R = \\rho\\frac{L}{\\pi r^2} = 2,82\\cdot 10^{-8}\\cdot\\frac{10^5}{\\pi(8\\cdot 10^{-3})^2} \\approx 14,03\\ \\Omega \\approx 14\\ \\Omega$.',
        },
        {
          question_id: 'S10',
          passage_id: 'P_SCI_02',
          question_type: 'short_answer',
          content:
            'Giá trị công suất hao phí khi truyền tải điện ở hiệu điện thế $10kV$ là _____ $MW$, và giá trị công suất hao phí khi hiệu điện thế truyền tải là $500kV$ là _____ $MW$ (không làm tròn các bước trung gian, làm tròn kết quả cuối cùng đến hàng phần nguyên).',
          input_type: 'text',
          correct_answer: '35064; 14',
          accepted_answers: ['35064; 14', '35064, 14', '35064;14'],
          explanation: 'Với $U = 10kV$: $P_{hp} \\approx 35064\\text{ MW}$; với $U = 500kV$: $P_{hp} \\approx 14\\text{ MW}$.',
        },
        // Passage 3: Thí nghiệm di chuyển các chất qua màng (11-15)
        {
          question_id: 'S11',
          passage_id: 'P_SCI_03',
          question_type: 'drag_and_drop',
          content:
            'Kéo thả đáp án chính xác vào ô trống.\nDự đoán khối lượng lúc sau trừ khối lượng ban đầu của quả trứng C sẽ [blank_1] so với quả trứng B.',
          drag_pool: ['cao hơn', 'thấp hơn', 'giống nhau'],
          correct_answer: { blank_1: 'thấp hơn' },
          explanation: 'Cốc 3 có nồng độ muối 20% cao hơn cốc 2 (10%) nên trứng C mất nhiều nước hơn -> hiệu khối lượng âm hơn (thấp hơn).',
        },
        {
          question_id: 'S12',
          passage_id: 'P_SCI_03',
          question_type: 'true_false',
          content: 'Dựa vào thông tin bài đọc, hoàn thành câu hỏi dưới đây bằng cách chọn đáp án đúng hoặc sai.',
          sub_items: [
            { id: 'a', text: 'Sau thí nghiệm, nồng độ các chất tan bên trong quả trứng B cao hơn so với trước thí nghiệm.', correct_answer: true },
            { id: 'b', text: 'Kết quả thí nghiệm sẽ không thay đổi nếu phần bên trong của quả trứng này được thay bằng nước cất.', correct_answer: false },
            { id: 'c', text: 'Cả ba quả trứng đều xảy ra quá trình thẩm thấu của nước qua bề mặt trứng.', correct_answer: true },
          ],
          explanation: 'a) Trứng B mất nước nên nồng độ chất tan bên trong tăng. b) Thay bằng nước cất thì cốc 1 sẽ không còn chênh lệch thế nước.',
        },
        {
          question_id: 'S13',
          passage_id: 'P_SCI_03',
          question_type: 'drag_and_drop',
          content:
            'Kéo thả đáp án chính xác vào ô trống (kéo đúng thứ tự).\n- Khối lượng của quả trứng A [blank_1] khi cho vào cốc 1.\n- Khối lượng của quả trứng B [blank_2] khi cho vào cốc 2.\n- Khối lượng của quả trứng C [blank_3] khi cho vào cốc 3.',
          drag_pool: ['tăng', 'giảm', 'không đổi', 'giảm', 'tăng', 'không đổi'],
          correct_answer: { blank_1: 'tăng', blank_2: 'giảm', blank_3: 'giảm' },
          explanation: 'Cốc 1 nhược trương nên trứng A tăng khối lượng; cốc 2, 3 ưu trương nên trứng B, C giảm khối lượng.',
        },
        {
          question_id: 'S14',
          passage_id: 'P_SCI_03',
          question_type: 'single_choice',
          content: 'Thí nghiệm trên chứng minh đặc điểm gì về sự di chuyển của nước qua màng sinh chất?',
          options: [
            { id: 'A', text: 'Nước có thể đi qua màng từ nơi có nồng độ chất tan thấp sang nơi có nồng độ chất tan cao.' },
            { id: 'B', text: 'Nước chỉ đi qua màng khi có tiêu hao năng lượng.' },
            { id: 'C', text: 'Muối trong dung dịch dễ dàng đi qua màng cùng với nước.' },
            { id: 'D', text: 'Nước đi qua màng sinh chất theo cả hai chiều với tốc độ như nhau.' },
          ],
          correct_answer: 'A',
          explanation: 'Nước thẩm thấu thụ động từ nơi có nồng độ chất tan thấp (thế nước cao) sang nơi có nồng độ chất tan cao.',
        },
        {
          question_id: 'S15',
          passage_id: 'P_SCI_03',
          question_type: 'multiple_choice',
          content: 'Những yếu tố nào có thể gây sai số trong quá trình tiến hành thí nghiệm này?',
          options: [
            { id: 'A', text: 'Quá trình lấy trứng ra khỏi dung dịch làm vỡ trứng.' },
            { id: 'B', text: 'Thời gian ngâm các trứng trong dung dịch không bằng nhau.' },
            { id: 'C', text: 'Nước trong cốc bị bay hơi làm thay đổi nồng độ dung dịch.' },
            { id: 'D', text: 'Dung dịch muối loãng hơn so với yêu cầu do cân đong không chính xác.' },
          ],
          correct_answer: ['B', 'C', 'D'],
          explanation: 'Các yếu tố B, C, D đều làm sai lệch kết quả thẩm thấu.',
        },
        // Passage 4: Chuyển động tròn đều (16-20)
        {
          question_id: 'S16',
          passage_id: 'P_SCI_04',
          question_type: 'single_choice',
          content: 'Lực hướng tâm tác dụng vào vật chuyển động:',
          options: [
            { id: 'A', text: 'tròn đều và gây ra gia tốc hướng tâm.' },
            { id: 'B', text: 'thẳng đều và gây ra gia tốc hướng tâm.' },
            { id: 'C', text: 'thẳng nhanh đều và gây ra gia tốc hướng tâm.' },
            { id: 'D', text: 'thẳng chậm dần và gây ra gia tốc hướng tâm.' },
          ],
          correct_answer: 'A',
          explanation: 'Lực hướng tâm tác dụng lên vật chuyển động tròn đều và gây ra gia tốc hướng tâm.',
        },
        {
          question_id: 'S17',
          passage_id: 'P_SCI_04',
          question_type: 'drag_and_drop',
          content:
            'Hoàn thành câu sau bằng cách kéo thả các từ/cụm từ vào đúng vị trí\n- Lực hướng tâm và lực li tâm có cùng [blank_1] và ngược [blank_2].\n- Độ lớn của lực hướng tâm bằng tích của [blank_3] vật và gia tốc [blank_4] của vật.\n- Chiều của lực hướng tâm là chiều của [blank_5].',
          drag_pool: [
            'phương',
            'hướng',
            'khối lượng',
            'hướng tâm',
            'gia tốc trọng trường',
            'gia tốc hướng tâm',
            'li tâm',
          ],
          correct_answer: {
            blank_1: 'phương',
            blank_2: 'hướng',
            blank_3: 'khối lượng',
            blank_4: 'hướng tâm',
            blank_5: 'gia tốc hướng tâm',
          },
          explanation: '$\\vec{F}_{ht} = -\\vec{F}_{lt}$ và $\\vec{F}_{ht} = m\\vec{a}_{ht}$.',
        },
        {
          question_id: 'S18',
          passage_id: 'P_SCI_04',
          question_type: 'multiple_choice',
          content:
            'Chọn các đáp án đúng trong các nhận định sau.\nCho một vật nặng được buộc vào một sợi dây không dãn, coi như con lắc đơn và được quay đều. Bỏ qua các lực nhỏ, khi đó vật nặng chịu tác dụng của:',
          options: [
            { id: 'A', text: 'Trọng lực.' },
            { id: 'B', text: 'Lực hướng tâm.' },
            { id: 'C', text: 'Lực ma sát.' },
            { id: 'D', text: 'Lực căng dây.' },
          ],
          correct_answer: ['A', 'D'],
          explanation: 'Vật chịu tác dụng của trọng lực và lực căng dây (hợp lực của chúng đóng vai trò lực hướng tâm).',
        },
        {
          question_id: 'S19',
          passage_id: 'P_SCI_04',
          question_type: 'single_choice',
          content:
            'Một ô tô chuyển động trên một đoạn đường nằm ngang là một cung tròn bán kính $100m$, biết hệ số ma sát trượt giữa oto và mặt đường $\\mu = 0,4$, các bánh xe đều là bánh phát động. Lấy $g = 10m/s^2$. Lực đóng vai trò là lực hướng tâm là lực nào?',
          options: [
            { id: 'A', text: 'Trọng lực' },
            { id: 'B', text: 'Lực ma sát nghỉ' },
            { id: 'C', text: 'Lực ma sát trượt' },
            { id: 'D', text: 'Phản lực' },
          ],
          correct_answer: 'B',
          explanation: 'Khi xe chuyển động không trượt trên cung tròn nằm ngang, lực ma sát nghỉ đóng vai trò lực hướng tâm.',
        },
        {
          question_id: 'S20',
          passage_id: 'P_SCI_04',
          question_type: 'single_choice',
          content: 'Tốc độ tối đa mà xe trên có thể đi mà không bị trượt là:',
          options: [
            { id: 'A', text: '$20km/h$.' },
            { id: 'B', text: '$15cm/s$.' },
            { id: 'C', text: '$20m/s$.' },
            { id: 'D', text: '$20cm/ph$.' },
          ],
          correct_answer: 'C',
          explanation: '$v_{\\max} = \\sqrt{\\mu g r} = \\sqrt{0,4 \\cdot 10 \\cdot 100} = 20\\text{ m/s}$.',
        },
        // Passage 5: Hằng số cân bằng (21-25)
        {
          question_id: 'S21',
          passage_id: 'P_SCI_05',
          question_type: 'true_false',
          content: 'Chọn đúng hoặc sai cho mỗi nhận định dưới đây:',
          sub_items: [
            { id: 'a', text: 'Ở trạng thái cân bằng, các chất không phản ứng với nhau nên nồng độ các chất không thay đổi.', correct_answer: false },
            { id: 'b', text: 'Hằng số cân bằng càng lớn thì phản ứng thuận càng chiếm ưu thế hơn.', correct_answer: true },
            { id: 'c', text: 'Theo thời gian, nồng độ chất A và B luôn giảm đi.', correct_answer: false },
            { id: 'd', text: 'Khi cân bằng chuyển dịch sang một trạng thái cân bằng mới thì tại đó tốc độ của phản ứng thuận bằng tốc độ của phản ứng nghịch.', correct_answer: true },
          ],
          explanation: 'Cân bằng hóa học là cân bằng động ($v_t = v_n \\ne 0$). Khi cân bằng, nồng độ không đổi chứ không luôn giảm.',
        },
        {
          question_id: 'S22',
          passage_id: 'P_SCI_05',
          question_type: 'single_choice',
          content:
            'Khi trời có mưa dông kèm sấm sét, dưới tác dụng của tia lửa điện (hoặc ở nhiệt độ rất cao trên $3000^\\circ\\text{C}$), nitrogen kết hợp với oxygen trong bầu khí quyển để tạo ra nitrogen monoxide với hiệu suất rất thấp: $N_2(g) + O_2(g) \\rightleftharpoons 2NO(g)$. Nhận xét nào dưới đây sai về quá trình trên?',
          options: [
            { id: 'A', text: 'Ở điều kiện thường, phản ứng thuận không thể tự xảy ra được.' },
            { id: 'B', text: 'Khí nitrogen monoxide rất dễ bị phân hủy.' },
            { id: 'C', text: 'Chiều nghịch của phản ứng trên sẽ giải phóng năng lượng ra môi trường dưới dạng nhiệt.' },
            { id: 'D', text: 'Chiều thuận của phản ứng trên là chiều phân hủy nitrogen monoxide.' },
          ],
          correct_answer: 'D',
          explanation: 'Chiều thuận là chiều tạo thành $NO$, chiều nghịch mới là chiều phân hủy $NO$.',
        },
        {
          question_id: 'S23',
          passage_id: 'P_SCI_05',
          question_type: 'single_choice',
          content: 'Phát biểu dưới đây là đúng hay sai?\nPhản ứng thuận nghịch sẽ đến một thời điểm phản ứng xảy ra hoàn toàn và dừng lại.',
          options: [
            { id: 'A', text: 'Đúng.' },
            { id: 'B', text: 'Sai.' },
          ],
          correct_answer: 'B',
          explanation: 'Phản ứng thuận nghịch không bao giờ xảy ra hoàn toàn và không dừng lại mà đạt trạng thái cân bằng động.',
        },
        {
          question_id: 'S24',
          passage_id: 'P_SCI_05',
          question_type: 'multiple_choice',
          content:
            '$NH_3$ là một base yếu được thừa nhận theo thuyết Brønsted - Lowry bởi trong dung dịch, $NH_3$ tương tác với $H_2O$ theo cân bằng: $NH_3 + H_2O \\rightleftharpoons NH_4^+ + OH^-; \\Delta H < 0$. Chọn các nhận định không đúng trong các nhận định dưới đây?',
          options: [
            { id: 'A', text: 'Khi cho thêm dung dịch $HCl$ vào trong dung dịch $NH_3$, cân bằng chuyển dịch theo chiều thuận.' },
            { id: 'B', text: 'Nếu đun nóng, cân bằng chuyển dịch theo chiều thuận.' },
            { id: 'C', text: 'Khi cho thêm dung dịch $NaOH$ vào dung dịch $NH_3$ ban đầu thì tăng sự chuyển hóa thành $NH_4^+$ và $OH^-$.' },
            { id: 'D', text: 'Ở điều kiện thường, phản ứng xảy ra càng lâu thì trong dung dịch càng nhiều $NH_4^+$ và $OH^-$ và sẽ đến lúc trong dung dịch chỉ còn $NH_4^+$ và $OH^-$.' },
          ],
          correct_answer: ['B', 'C', 'D'],
          explanation: 'Đun nóng làm cân bằng chuyển dịch theo chiều nghịch (thu nhiệt). Thêm $NaOH$ tăng $[OH^-]$ nên chuyển dịch nghịch. Cân bằng không thể chuyển hóa 100%.',
        },
        {
          question_id: 'S25',
          passage_id: 'P_SCI_05',
          question_type: 'single_choice',
          content:
            'Trong phản ứng tổng hợp ammonia sau đây, có thể làm cách nào để thu được nhiều khí $NH_3$ nhất?\n$$N_2(g) + 3H_2(g) \\rightleftharpoons 2NH_3(g); \\Delta H = -92\\text{ kJ}$$',
          options: [
            { id: 'A', text: 'giảm nhiệt độ và giảm áp suất.' },
            { id: 'B', text: 'tăng nhiệt độ và tăng áp suất.' },
            { id: 'C', text: 'giảm nhiệt độ và tăng áp suất.' },
            { id: 'D', text: 'tăng nhiệt độ và giảm áp suất.' },
          ],
          correct_answer: 'C',
          explanation: '$\\Delta H < 0$ (tỏa nhiệt) và số mol khí giảm ($4 \\to 2$), nên giảm nhiệt độ và tăng áp suất để cân bằng chuyển dịch sang phải.',
        },
        // Passage 6: Hiệu ứng cổ chai (26-30)
        {
          question_id: 'S26',
          passage_id: 'P_SCI_06',
          question_type: 'single_choice',
          content:
            'Hiện tượng cháy rừng làm quần thể hươu có số lượng từ $2000$ con đã giảm xuống còn $50$ con, sau đó quần thể phục hồi nhưng thành phần kiểu gene có sự thay đổi. Đây là ví dụ của hiện tượng:',
          options: [
            { id: 'A', text: 'Phiêu bạt di truyền.' },
            { id: 'B', text: 'Đột biến.' },
            { id: 'C', text: 'Chọn lọc tự nhiên.' },
            { id: 'D', text: 'Hiệu ứng kẻ sáng lập.' },
          ],
          correct_answer: 'A',
          explanation: 'Đây là hiệu ứng cổ chai, thuộc phiêu bạt di truyền (yếu tố ngẫu nhiên).',
        },
        {
          question_id: 'S27',
          passage_id: 'P_SCI_06',
          question_type: 'drag_and_drop',
          content:
            'Kéo thả đáp án chính xác vào ô trống.\nSau hiệu ứng thắt cổ chai tần số [blank_1] thay đổi một cách [blank_2] trong quần thể.',
          drag_pool: ['allele', 'kiểu gene', 'nhanh chóng', 'từ từ'],
          correct_answer: { blank_1: 'allele', blank_2: 'nhanh chóng' },
          explanation: 'Hiệu ứng cổ chai làm thay đổi tần số allele một cách đột ngột (nhanh chóng).',
        },
        {
          question_id: 'S28',
          passage_id: 'P_SCI_06',
          question_type: 'single_choice',
          content: 'Hậu quả trực tiếp của hiệu ứng cổ chai trong ví dụ quần thể hươu là.',
          options: [
            { id: 'A', text: 'Quần thể có khả năng chống chịu tốt hơn với môi trường.' },
            { id: 'B', text: 'Quần thể giảm tính đa dạng di truyền, dễ thoái hóa.' },
            { id: 'C', text: 'Quần thể hình thành nhiều biến dị tổ hợp hơn.' },
            { id: 'D', text: 'Quần thể có thêm nhiều đột biến mới.' },
          ],
          correct_answer: 'B',
          explanation: 'Từ quần thể đa dạng ban đầu giảm đột ngột chỉ còn 50 cá thể đa số lông sáng -> giảm đa dạng di truyền.',
        },
        {
          question_id: 'S29',
          passage_id: 'P_SCI_06',
          question_type: 'single_choice',
          content: 'Trong trường hợp quần thể hươu, đặc điểm lông sáng trở nên phổ biến chủ yếu vì.',
          options: [
            { id: 'A', text: 'Lông sáng giúp hươu ngụy trang tốt hơn nên được chọn lọc giữ lại.' },
            { id: 'B', text: 'Hươu lông sáng sống sót do sự ngẫu nhiên khi cháy rừng.' },
            { id: 'C', text: 'Đột biến tạo ra thêm nhiều cá thể lông sáng.' },
            { id: 'D', text: 'Lông sáng là kiểu hình trội nên ngày càng lan rộng.' },
          ],
          correct_answer: 'B',
          explanation: 'Bài đọc khẳng định sự sống sót hoàn toàn ngẫu nhiên, không liên quan đến khả năng chống chịu hay thích nghi.',
        },
        {
          question_id: 'S30',
          passage_id: 'P_SCI_06',
          question_type: 'true_false',
          content: 'Dựa vào thông tin bài đọc về hiệu ứng cổ chai, hoàn thành câu hỏi dưới đây bằng cách chọn đáp án đúng hoặc sai.',
          sub_items: [
            { id: 'a', text: 'Hiệu ứng cổ chai không làm thay đổi tần số allele và thành phần kiểu gen của quần thể.', correct_answer: false },
            { id: 'b', text: 'Tạo ra biến dị tổ hợp cung cấp nguồn nguyên liệu thứ cấp cho tiến hoá.', correct_answer: false },
            { id: 'c', text: 'Có thể sẽ làm giảm tính đa dạng di truyền của quần thể.', correct_answer: true },
            { id: 'd', text: 'Hình vẽ trên miêu tả hiện tượng phiêu bạt di truyền hay yếu tố ngẫu nhiên.', correct_answer: true },
          ],
          explanation: 'Hiệu ứng cổ chai là phiêu bạt di truyền, làm thay đổi đột ngột tần số allele và giảm đa dạng di truyền.',
        },
        // Passage 7: Glucose (31-35)
        {
          question_id: 'S31',
          passage_id: 'P_SCI_07',
          question_type: 'multiple_choice',
          content: 'Glucose ở dạng mạch hở có những tính chất của những loại nhóm chức nào dưới đây:',
          options: [
            { id: 'A', text: 'Alcohol' },
            { id: 'B', text: 'Phenol' },
            { id: 'C', text: 'Ether' },
            { id: 'D', text: 'Aldehyde' },
          ],
          correct_answer: ['A', 'D'],
          explanation: 'Glucose mạch hở có 5 nhóm $-OH$ (alcohol) và 1 nhóm $-CHO$ (aldehyde).',
        },
        {
          question_id: 'S32',
          passage_id: 'P_SCI_07',
          question_type: 'single_choice',
          content: 'Phản ứng của glucose với chất nào sau đây chứng minh được rằng glucose có tồn tại cấu trúc dạng vòng?',
          options: [
            { id: 'A', text: '$AgNO_3/NH_3$.' },
            { id: 'B', text: '$Br_2/H_2O$.' },
            { id: 'C', text: '$CH_3OH/HCl$.' },
            { id: 'D', text: '$Cu(OH)_2$.' },
          ],
          correct_answer: 'C',
          explanation: 'Dạng vòng của glucose phản ứng với $CH_3OH$ (xúc tác $HCl$ khan) tạo methyl glucoside.',
        },
        {
          question_id: 'S33',
          passage_id: 'P_SCI_07',
          question_type: 'true_false',
          content: 'Chọn Đúng hoặc Sai cho các nhận định sau:',
          sub_items: [
            { id: 'a', text: 'Ở dạng mạch vòng, glucose có khả năng tạo tối đa $5$ nhóm ester.', correct_answer: true },
            { id: 'b', text: 'Tính chất của aldehyde được thể hiện trên dạng mạch vòng của glucose.', correct_answer: false },
            { id: 'c', text: 'Glucose được ứng dụng làm thuốc truyền tĩnh mạch, giúp phục hồi thể lực và sức khỏe nhanh chóng.', correct_answer: true },
            { id: 'd', text: 'Đường maltose có công thức cấu tạo được thành lập khi nối carbon số $1$ của phân tử glucose này với carbon số $4$ của phân tử glucose kia bằng $1$ liên kết glycoside ($-O-$), cả $2$ vị trí này sau đó không còn nhóm $-OH$. Phân tử khối của maltose là $342$.', correct_answer: true },
          ],
          explanation: 'a) Dạng vòng vẫn có 5 nhóm $-OH$ (4 OH ancol + 1 OH hemiacetal). b) Sai, tính chất aldehyde thể hiện ở dạng mạch hở. c, d) Đúng.',
        },
        {
          question_id: 'S34',
          passage_id: 'P_SCI_07',
          question_type: 'short_answer',
          content:
            'Lên men glucose, thu được ethanol theo phương trình sau:\n$$C_6H_{12}O_6 \\to 2C_2H_5OH + 2CO_2$$\nSử dụng $100g$ glucose để lên men rượu, hấp thụ hoàn toàn lượng $CO_2$ sinh ra vào dung dịch nước vôi trong dư, thu được $100g$ kết tủa. Tại thời điểm xét:\n- Lượng ethanol sinh ra là _____ $g$.\n- Hiệu suất phản ứng là _____ $\\%$.',
          input_type: 'text',
          correct_answer: '46; 90',
          accepted_answers: ['46; 90', '46, 90', '46;90'],
          explanation: '$n_{CaCO_3} = 1\\text{ mol} \\Rightarrow n_{CO_2} = 1\\text{ mol} \\Rightarrow n_{C_2H_5OH} = 1\\text{ mol} \\Rightarrow m = 46\\text{ g}$. $n_{\\text{glc pư}} = 0,5\\text{ mol} \\Rightarrow H = \\frac{0,5 \\cdot 180}{100} = 90\\%$.',
        },
        {
          question_id: 'S35',
          passage_id: 'P_SCI_07',
          question_type: 'short_answer',
          content:
            'Điền một số thích hợp vào ô trống (làm tròn đến hàng phần nguyên):\nMột nhà máy sản xuất thực hiện tráng bạc cho những chiếc gương soi với độ dày lớp bạc là $0,06\\mu m$. Biết bạc có khối lượng riêng là $10,49g/cm^3$, và mỗi tấm gương là một hình vuông kích thước $20 \\times 20cm$. Với $1$ tấn glucose, hiệu suất phản ứng là $75\\%$, sẽ tráng bạc thành công cho _____ triệu chiếc gương.',
          input_type: 'number',
          correct_answer: '36',
          accepted_answers: ['36'],
          explanation: '$m_{Ag} = \\frac{10^6}{180} \\cdot 2 \\cdot 108 \\cdot 0,75 = 9 \\cdot 10^5\\text{ g}$. Khối lượng bạc mỗi gương $= 400 \\cdot 6\\cdot 10^{-6} \\cdot 10,49 = 0,025176\\text{ g} \\Rightarrow N \\approx 35,75 \\cdot 10^6 \\approx 36$ triệu.',
        },
        // Passage 8: Bình Moka (36-40)
        {
          question_id: 'S36',
          passage_id: 'P_SCI_08',
          question_type: 'drag_and_drop',
          content:
            'Hoàn thành câu sau bằng cách kéo thả các từ/cụm từ vào đúng vị trí\nKhi bình nóng lên tới nhiệt độ [blank_1] của nước, [blank_2] được tạo thành ở ngăn dưới dịch chuyển lên do áp suất đi qua đường ống qua bột cà phê chứa màu sắc và mùi vị và tiếp tục đi lên [blank_3] thành dạng lỏng ở bình chứa phía trên.',
          drag_pool: ['nóng chảy', 'hóa hơi', 'sôi', 'hơi nước', 'nước', 'ngưng tụ'],
          correct_answer: { blank_1: 'sôi', blank_2: 'hơi nước', blank_3: 'ngưng tụ' },
          explanation: 'Nước đạt nhiệt độ sôi tạo hơi nước tăng áp suất đẩy lên, qua cà phê rồi ngưng tụ ở bình trên.',
        },
        {
          question_id: 'S37',
          passage_id: 'P_SCI_08',
          question_type: 'single_choice',
          content:
            'Sau khi máy pha được pha sẵn nước và bột cà phê, nhưng trước khi đưa lên bếp, nhiệt độ là $20^\\circ\\text{C}$ và tổng áp suất đo được là $102,2kPa$. Xác định áp suất riêng phần không khí ($20^\\circ\\text{C}$) trong bình chứa dưới.',
          options: [
            { id: 'A', text: '$100kPa$.' },
            { id: 'B', text: '$99,9kPa$.' },
            { id: 'C', text: '$98kPa$.' },
            { id: 'D', text: '$97kPa$.' },
          ],
          correct_answer: 'B',
          explanation: 'Theo Bảng 1 tại $20^\\circ\\text{C}$: $p_{\\text{nuoc}} = 2,34\\text{ kPa} \\Rightarrow p_{\\text{khi}} = 102,2 - 2,34 = 99,86 \\approx 99,9\\text{ kPa}$.',
        },
        {
          question_id: 'S38',
          passage_id: 'P_SCI_08',
          question_type: 'single_choice',
          content:
            'Ở nhiệt độ gần giá trị nào thì cà phê bắt đầu xuất hiện ở bình trên trong máy pha, nếu có $100ml$ không khí ở bình dưới? Nước trước tiên phải lấp đầy đường ống, tổng cộng $48ml$.',
          options: [
            { id: 'A', text: '$83^\\circ\\text{C}$.' },
            { id: 'B', text: '$56^\\circ\\text{C}$.' },
            { id: 'C', text: '$67^\\circ\\text{C}$.' },
            { id: 'D', text: '$49^\\circ\\text{C}$.' },
          ],
          correct_answer: 'C',
          explanation: 'Dựa vào Hình 2 trên đường $100ml$, tại lượng nước dịch chuyển $48ml$ ứng với nhiệt độ khoảng $67^\\circ\\text{C}$.',
        },
        {
          question_id: 'S39',
          passage_id: 'P_SCI_08',
          question_type: 'single_choice',
          content:
            'Với tốc độ gia nhiệt $10^\\circ\\text{C}/\\text{phút}$, khoảng sau bao lâu thì bình trên chứa đủ cà phê cho hai cốc là $90ml$? Sử dụng dữ kiện được cung cấp ở câu trên',
          options: [
            { id: 'A', text: '$5$ phút' },
            { id: 'B', text: '$6$ phút' },
            { id: 'C', text: '$8$ phút' },
            { id: 'D', text: '$7$ phút' },
          ],
          correct_answer: 'B',
          explanation: 'Lượng nước dịch chuyển cần $48 + 90 = 138ml$, trên đường $100ml$ ứng với khoảng $80^\\circ\\text{C}$. Từ $20^\\circ\\text{C}$ lên $80^\\circ\\text{C}$ mất $\\frac{80-20}{10} = 6$ phút.',
        },
        {
          question_id: 'S40',
          passage_id: 'P_SCI_08',
          question_type: 'single_choice',
          content:
            'Giải thích tại sao khi đang nóng chảy, nhiệt độ của nước đá không tăng dù vẫn nhận được nhiệt năng. Năng lượng mà nó nhận được lúc này dùng để làm gì?',
          options: [
            { id: 'A', text: 'Nhiệt độ của chất rắn không tăng lên vì nhiệt năng bị mất đi do môi trường xung quanh trong giai đoạn này là rất lớn.' },
            { id: 'B', text: 'Nhiệt độ của chất rắn không tăng lên vì nhiệt năng được sử dụng để phá vỡ cấu trúc tinh thể và cung cấp động năng cho các phân tử nước đá.' },
            { id: 'C', text: 'Nhiệt độ của chất rắn không tăng lên vì nhiệt năng được sử dụng để làm nước đá tan thành dạng lỏng.' },
            { id: 'D', text: 'Nhiệt độ của chất rắn không tăng lên vì nhiệt năng được sử dụng để làm nóng không khí xung quanh nó.' },
          ],
          correct_answer: 'B',
          explanation: 'Trong quá trình nóng chảy, nhiệt năng nhận được dùng để phá vỡ mạng tinh thể nước đá chuyển sang trạng thái lỏng.',
        },
      ],
    },
  ],
};

const result = await processAndSaveTsaExam({
  tsaJson: examJson,
  examId: 'tsa-2027-shiba-02',
});

console.log(JSON.stringify(result, null, 2));
