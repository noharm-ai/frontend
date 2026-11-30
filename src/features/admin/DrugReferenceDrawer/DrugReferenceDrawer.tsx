import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Spin, Drawer } from "antd";
import { SettingOutlined } from "@ant-design/icons";
import DOMPurify from "dompurify";

import { getErrorMessage } from "utils/errorHandler";
import notification from "components/notification";
import { fetchSubstance } from "features/admin/Substance/SubstanceFormSlice";
import { useAppDispatch, useAppSelector } from "store/index";
import { setDrawerSctid, fetchDrugReference } from "./DrugReferenceDrawerSlice";
import Button from "components/Button";

interface IDrugReferenceDrawerProps {
  placement?: "top" | "right" | "bottom" | "left";
}

export function DrugReferenceDrawer({
  placement = "left",
}: IDrugReferenceDrawerProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const sctid = useAppSelector(
    (state) => state.admin.drugReferenceDrawer.sctid,
  );
  const data = useAppSelector((state) => state.admin.drugReferenceDrawer.data);
  const status = useAppSelector(
    (state) => state.admin.drugReferenceDrawer.status,
  );
  const [size, setSize] = useState(400);

  useEffect(() => {
    if (sctid) {
      dispatch(fetchDrugReference({ sctid })).then(
        (response: { error?: unknown; payload?: unknown }) => {
          if (response.error) {
            notification.error({
              message: getErrorMessage(response, t),
            });
          }
        },
      );
    }
  }, [sctid, dispatch, t]);

  return (
    <Drawer
      title={data?.name || "--"}
      open={!!sctid}
      onClose={() => dispatch(setDrawerSctid(null))}
      mask={false}
      placement={placement}
      size={size}
      resizable={{
        onResize: (newSize) => setSize(newSize),
      }}
      extra={
        <Button
          onClick={() => sctid && dispatch(fetchSubstance(sctid))}
          icon={<SettingOutlined />}
          disabled={!sctid}
        />
      }
    >
      <Spin spinning={status === "loading"}>
        {data?.ref ? (
          <div
            dangerouslySetInnerHTML={{
              __html: DOMPurify.sanitize(data.ref),
            }}
          />
        ) : (
          <p>
            {" "}
            {status !== "loading" && (
              <>Este medicamento não possui referência cadastrada</>
            )}
          </p>
        )}
      </Spin>
    </Drawer>
  );
}
