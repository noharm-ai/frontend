import { useState } from "react";
import type { TableColumnsType } from "antd";
import {
  AppstoreOutlined,
  PlusOutlined,
  RetweetOutlined,
  OrderedListOutlined,
} from "@ant-design/icons";

import Button from "components/Button";
import Table from "components/Table";
import Empty from "components/Empty";
import Tooltip from "components/Tooltip";
import BackTop from "components/BackTop";
import { useAppDispatch, useAppSelector } from "src/store";
import { PageHeader } from "styles/PageHeader.style";
import { PageCard } from "styles/Utils.style";
import CopyExamsModal from "features/admin/Exam/CopyExams/CopyExams";
import MostFrequentExamsModal from "features/admin/Exam/MostFrequent/MostFrequent";
import { toDataSource } from "utils/index";
import { setExam } from "./ExamForm/ExamFormSlice";
import { upsertExamInList, IAdminExam } from "./ExamSlice";
import { ExamForm } from "./ExamForm/ExamForm";
import ExamsOrder from "./ExamsOrder/ExamsOrder";
import { Filter } from "./Filter/Filter";
import { examColumns, IExamRow } from "./Table/columns";
import PermissionService from "services/PermissionService";
import Permission from "models/Permission";
import { canWriteExamConfig } from "./examPermissions";
import { ConfigManagerContact } from "features/admin/ConfigManagerContact/ConfigManagerContact";
import { KnowledgeBaseIcon } from "features/knowledgeBase/KnowledgeBaseIcon/KnowledgeBaseIcon";

const emptyText = (
  <Empty
    image={Empty.PRESENTED_IMAGE_SIMPLE}
    description="Nenhum dado encontrado."
  />
);

export function Exam() {
  const dispatch = useAppDispatch();
  const exams = useAppSelector((state) => state.admin.exam.exams.list);
  const status = useAppSelector((state) => state.admin.exam.exams.status);

  const [copyExamsVisible, setCopyExamsVisible] = useState(false);
  const [mostFrequentModalVisible, setMostFrequentModalVisible] =
    useState(false);
  const [examsOrderVisible, setExamsOrderVisible] = useState(false);
  const canWrite = canWriteExamConfig();

  const onShowExamModal = (data: IExamRow) => {
    dispatch(setExam({ idSegment: data.idSegment, type: data.type }));
  };

  const addExamModal = () => {
    dispatch(setExam({ new: true, active: true }));
  };

  const dsExams = toDataSource(exams, null, {
    showModal: onShowExamModal,
  });

  return (
    <>
      <PageHeader>
        <div>
          <h1 className="page-header-title" data-kb="admin.exams.title">
            Exames
            <KnowledgeBaseIcon anchor="admin.exams.articles" label="Exames" />
          </h1>
          <div className="page-header-legend">Configuração de exames</div>
        </div>
        <div className="page-header-actions">
          {canWrite &&
            PermissionService().has(Permission.ADMIN_EXAMS__COPY) && (
              <>
                <Tooltip title="Clique para mais informações">
                  <Button
                    type="primary"
                    icon={<RetweetOutlined />}
                    onClick={() => setCopyExamsVisible(true)}
                  >
                    Copiar Exames
                  </Button>
                </Tooltip>

                <Tooltip title="Clique para mais informações">
                  <Button
                    type="primary"
                    icon={<OrderedListOutlined />}
                    onClick={() => setMostFrequentModalVisible(true)}
                  >
                    Exames Mais Frequentes
                  </Button>
                </Tooltip>
              </>
            )}
          {canWrite && (
            <>
              <Button
                type="primary"
                className="gtm-bt-add-exam"
                onClick={addExamModal}
                icon={<PlusOutlined />}
              >
                Adicionar Exame
              </Button>

              <Button
                type="primary"
                onClick={() => setExamsOrderVisible(true)}
                icon={<AppstoreOutlined />}
              >
                Card de Exames
              </Button>
            </>
          )}
        </div>
      </PageHeader>

      {!canWrite && <ConfigManagerContact action="criar ou alterar exames" />}

      <Filter />

      <PageCard>
        <Table
          // components/Table is still JS, so it types its rows as unknown
          columns={examColumns() as TableColumnsType<unknown>}
          pagination={false}
          loading={status === "loading"}
          locale={{ emptyText }}
          dataSource={status === "loading" ? [] : dsExams}
          rowKey="type"
        />
      </PageCard>

      <BackTop />

      <ExamForm
        onAfterSave={(exam: IAdminExam) => dispatch(upsertExamInList(exam))}
      />
      <ExamsOrder open={examsOrderVisible} setOpen={setExamsOrderVisible} />
      <CopyExamsModal open={copyExamsVisible} setOpen={setCopyExamsVisible} />
      <MostFrequentExamsModal
        open={mostFrequentModalVisible}
        setOpen={setMostFrequentModalVisible}
      />
    </>
  );
}
