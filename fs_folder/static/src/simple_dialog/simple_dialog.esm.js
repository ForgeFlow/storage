import {Component, signal, t, useProps} from "@odoo/owl";
import {Dialog} from "@web/core/dialog/dialog";
import {_t} from "@web/core/l10n/translation";

const isValidTitle = (m) =>
    typeof m === "string" ||
    (typeof m === "object" && typeof m.toString === "function");

export class SimpleDialog extends Component {
    static template = "fs_folder.SimpleDialog";
    static components = {Dialog};
    props = useProps({
        close: t.function(),
        title: t.customValidator(t.any(), isValidTitle).optional(_t("Confirmation")),
        body: t.string().optional(),
        value: t.string().optional(),
        confirm: t.function().optional(),
        confirmLabel: t.string().optional(_t("Ok")),
        confirmClass: t.string().optional("btn-primary"),
        cancel: t.function().optional(),
        cancelLabel: t.string().optional(_t("Cancel")),
        dismiss: t.function().optional(),
    });
    modalRef = signal.ref();
    inputRef = signal.ref();

    setup() {
        this.env.dialogData.dismiss = () => this._dismiss();
        this.isProcess = false;
    }

    async _cancel() {
        return this.execButton(this.props.cancel);
    }

    async _confirm() {
        return this.execButton(this.props.confirm);
    }

    async _dismiss() {
        return this.execButton(this.props.dismiss || this.props.cancel);
    }

    setButtonsDisabled(disabled) {
        this.isProcess = disabled;
        if (!this.modalRef()) {
            // Safety belt for stable versions
            return;
        }
        for (const button of [
            ...this.modalRef().querySelectorAll(".modal-footer button"),
        ]) {
            button.disabled = disabled;
        }
    }
    async execButton(callback) {
        if (this.isProcess) {
            return;
        }
        this.setButtonsDisabled(true);
        if (callback) {
            let shouldClose = true;
            try {
                /* eslint-disable-next-line callback-return */
                shouldClose = await callback(this.inputRef().value);
            } catch (e) {
                this.props.close();
                throw e;
            }
            if (shouldClose === false) {
                this.setButtonsDisabled(false);
                return;
            }
        }
        this.props.close();
    }
}
