import withLayout from "lib/withLayout";
import { Exam } from "features/admin/Exam/Exam";

const layoutProps = {};
const ExamWithLayout = withLayout(Exam, layoutProps);

export default ExamWithLayout;
