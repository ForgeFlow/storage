# Copyright 2025 ACSONE SA/NV
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl).

{
    "name": "Fs Folder",
    "summary": "Link folders of external file systems to Odoo records",
    "version": "20.0.1.0.0",
    "license": "LGPL-3",
    "author": "ACSONE SA/NV,Odoo Community Association (OCA)",
    "website": "https://github.com/OCA/storage",
    "depends": ["fs_storage", "bus"],
    "data": [
        "views/fs_storage.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "fs_folder/static/src/**/*",
        ],
    },
    "demo": [],
    "maintainers": ["lmignon"],
}
